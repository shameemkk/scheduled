
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import PQueue from 'p-queue';
import axios from 'axios';
import * as dotenv from 'dotenv';

dotenv.config();

// --- CONFIGURATION ---
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const MAX_CONCURRENCY = parseInt(process.env.MAX_CONCURRENCY || '50', 10);
const EXTERNAL_API_URL = process.env.EXTERNAL_API_URL || '';
const EXTERNAL_API_TIMEOUT = 300000;
const API_CALL_DELAY = parseInt(process.env.API_CALL_DELAY || '250', 10); // Delay in ms before each API call

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY in .env');
    process.exit(1);
}
if (!EXTERNAL_API_URL) {
    console.error('Missing EXTERNAL_API_URL in .env');
    process.exit(1);
}

// Stats
const stats = {
    processed: 0,
    errors: 0,
    active: 0,
    queuedInDb: 0
};

// Supabase Client
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});

// Concurrency Queue
const queue = new PQueue({ concurrency: MAX_CONCURRENCY });

let shuttingDown = false;

// --- UTILITIES ---

function normalizeResponse(items: any[]) {
    return items.map(item => {
        const data = item.json;
        if (data.success === true) {
            return {
                json: {
                    status: "completed",
                    emails: Array.isArray(data.emails) ? data.emails : [],
                    facebook_urls: Array.isArray(data.facebook_urls) ? data.facebook_urls : [],
                    message: null
                }
            };
        }
        if (data.error) {
            return {
                json: {
                    status: "error",
                    emails: [],
                    facebook_urls: [],
                    message: data.error.message || "Unknown error"
                }
            };
        }
        return {
            json: {
                status: "error",
                emails: [],
                facebook_urls: [],
                message: "Invalid response format"
            }
        };
    });
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// --- CORE WORKER LOGIC ---

async function processRow(row: any) {
    stats.active++;
    const start = Date.now();

    try {
        // Small delay to stagger concurrent API calls
        await sleep(API_CALL_DELAY);

        const response = await axios.post(EXTERNAL_API_URL, {
            url: row.url
        }, {
            timeout: EXTERNAL_API_TIMEOUT
        });

        const inputForNormalizer = [{ json: response.data }];
        const normalized = normalizeResponse(inputForNormalizer)[0].json;

        // Update DB using Supabase ORM
        const { error } = await supabase
            .from('email_scraper_node')
            .update({
                status: normalized.status,
                emails: normalized.emails,
                facebook_urls: normalized.facebook_urls,
                message: normalized.message,
                updated_at: new Date().toISOString()
            })
            .eq('id', row.id);

        if (error) throw error;

        if (normalized.status === 'error') stats.errors++;
        else stats.processed++;

    } catch (err: any) {
        stats.errors++;
        let errorMessage = 'Unknown fatal error';
        if (axios.isAxiosError(err)) {
            errorMessage = err.message;
            if (err.code === 'ECONNABORTED') errorMessage = 'Timeout';
            if (err.response) {
                const apiError = err.response.data?.error?.message || err.response.data?.message || JSON.stringify(err.response.data);
                errorMessage = `API Error ${err.response.status}: ${apiError}`;
            }
        } else if (err instanceof Error) {
            errorMessage = err.message;
        }

        // Error Update
        await supabase
            .from('email_scraper_node')
            .update({
                status: 'error',
                message: errorMessage,
                updated_at: new Date().toISOString()
            })
            .eq('id', row.id);

    } finally {
        stats.active--;
        const duration = Date.now() - start;
        console.log(`[Worker] Job ${row.id} finished in ${duration}ms (Active: ${stats.active})`);
    }
}

/**
 * Atomic Claim using RPC
 */
async function fetchAndClaim(slots: number): Promise<any[]> {
    if (slots <= 0) return [];

    // Use RPC 'get_next_urls' to perform the SKIP LOCKED select + update
    const { data, error } = await supabase
        .rpc('get_next_email_scraper_nodes', { batch_size: slots });

    if (error) {
        console.error('Error claiming rows via RPC:', error);
        return [];
    }

    return data || [];
}

async function mainLoop() {
    let backoffMs = 1000;
    const maxBackoff = 60000;

    console.log(`Starting Supabase worker with max concurrency: ${MAX_CONCURRENCY}`);

    // Startup Check
    const { count: queuedCount, error: qErr } = await supabase
        .from('email_scraper_node')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'queued');


    if (qErr) {
        console.error("Startup check failed. Check credentials/connection.", qErr);
    } else {
        console.log(`Startup Status: Queued=${queuedCount}`);

        if ((queuedCount || 0) === 0) {
            console.log('No queued items found. Checking for retryable error jobs...');
            
            // Re-queue error jobs with retry_count <= 2 using RPC
            const { data: retriedCount, error: retryErr } = await supabase
                .rpc('retry_error_jobs');

            if (retryErr) {
                console.error('Error retrying failed jobs:', retryErr);
            } else if (retriedCount && retriedCount > 0) {
                console.log(`♻️ Re-queued ${retriedCount} error jobs for retry.`);
            } else {
                console.warn('\n⚠️ WARNING: No queued or retryable error items found in database.');
            }
        }
    }

    while (!shuttingDown) {
        try {
            const currentPending = queue.pending;
            const slotsAvailable = MAX_CONCURRENCY - currentPending;

            if (slotsAvailable > 0) {
                const jobs = await fetchAndClaim(slotsAvailable);

                if (jobs.length > 0) {
                    backoffMs = 1000;
                    console.log(`Claimed ${jobs.length} jobs.`);
                    jobs.forEach(row => {
                        queue.add(() => processRow(row));
                    });
                } else {
                    if (queue.size === 0 && queue.pending === 0) {
                        // No queued jobs, check for retryable error jobs
                        const { data: retriedCount, error: retryErr } = await supabase
                            .rpc('retry_error_jobs');

                        if (!retryErr && retriedCount && retriedCount > 0) {
                            console.log(`♻️ Re-queued ${retriedCount} error jobs for retry.`);
                            backoffMs = 1000;
                            continue;
                        }

                        console.log(`Queue empty. Waiting ${backoffMs}ms...`);
                        await sleep(backoffMs);
                        backoffMs = Math.min(backoffMs * 2, maxBackoff);
                    } else {
                        await sleep(1000);
                    }
                }
            } else {
                await sleep(200);
            }
        } catch (error) {
            console.error("Main loop error:", error);
            await sleep(5000);
        }
    }
}

// --- SHUTDOWN HANDLING ---

async function gracefulShutdown(signal: string) {
    console.log(`\nReceived ${signal}. Shutting down...`);
    shuttingDown = true;
    console.log('Waiting for active jobs to complete...');
    await queue.onIdle();
    console.log('Goodbye.');
    process.exit(0);
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

mainLoop().catch(err => {
    console.error('Fatal crash:', err);
    process.exit(1);
});
