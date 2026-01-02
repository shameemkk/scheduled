# 📧 Email & Link Extraction Worker

**A simple, powerful tool that automatically finds emails and social media links from websites.**

---

## 🧐 What is this?
Think of this "Worker" as a tireless robot assistant. You give it a list of websites, and it goes through them one by one to find contact information (emails) and social media links (like Facebook or Instagram).

It is designed to be **reliable**:
- It won't crash easily.
- It can handle 50+ websites at the exact same time.
- If it stops, it picks up exactly where it left off.

---

## ✅ Prerequisites (What you need first)
Before starting, make sure you have these installed on your computer:

1.  **Node.js**: [Download here](https://nodejs.org/). (Required to run the code).
2.  **Supabase Account**: [Sign up here](https://supabase.com/). (This acts as your database/spreadsheet).

---

## 🚀 Setup Guide (Step-by-Step)

### Step 1: Prepare the Folder
1.  Download or unzip this project folder.
2.  Open your computer's **Terminal** (Mac/Linux) or **Command Prompt** (Windows).
3.  Navigate to this folder:
    ```bash
    cd path/to/backend
    ```

### Step 2: Install Libraries
In your terminal, run this command to download the necessary tools:
```bash
npm install
```

### Step 3: Setup the Database
1.  Log in to your **Supabase Dashboard**.
2.  Go to the **SQL Editor** (icon looking like `>_` on the left sidebar).
3.  Open the file `schema.sql` from this project folder with a text editor (like Notepad).
4.  Copy **all** the text from `schema.sql`.
5.  Paste it into the Supabase SQL Editor and click **RUN**.
    *   *Success:* You should see "Success, no rows returned".

### Step 4: Connect the Worker
1.  In the project folder, find the file named `.env.example`.
2.  Rename it to just `.env`.
3.  Open `.env` with a text editor.
4.  Fill in the keys (you can find these in Supabase Settings -> API):

    ```env
    # Your Supabase URL 
    SUPABASE_URL=https://your-project-id.supabase.co
    
    # Your Service Role Key (secret!)
    SUPABASE_SERVICE_KEY=eyJhbGciOiJIUzI...

    # How many websites to scan at once?
    MAX_CONCURRENCY=50

    # The tool that actually scrapes the page
    EXTERNAL_API_URL=http://localhost:3000/extract
    ```

---

## ▶️ How to Run

### Start the Worker
In your terminal, simply type:

```bash
npm run dev
```

**What you will see:**
- `Starting Supabase worker...`
- `Startup Status: Queued=100...`
- `Claimed 50 jobs.` (This means it started working!)
- `[Worker] Job 123 finished...` (This means a website was scanned successfully).

### How to Stop
To stop the worker, press **Ctrl + C** on your keyboard. It will finish the current tasks and then stop safely.

---

## 📊 How to Use & Check Results

All your data is stored in the **`email_scraper_node`** table in Supabase.

### 1. Adding Websites to Scan
You can manually add rows to the database, or use a script. You just need to provide:
- `url`: The website link (e.g., `https://example.com`)
- `client_tag`: A name for your project (e.g., `Test-Run-1`)
- `status`: Set this to `queued`.

### 2. Checking Progress
Go to the **Table Editor** in Supabase and open `email_scraper_node`. Look at the `status` column:

- **`queued`**: Waiting to be processed.
- **`processing`**: Currently being scanned.
- **`completed`**: Finished successfully! Check the `emails` column.
- **`error`**: Something went wrong (e.g., site was down). Check the `message` column.

### 3. Re-trying Failed Jobs
If some websites failed (maybe your internet cut out), you can tell the worker to try them again by running this SQL in Supabase:

```sql
UPDATE public.email_scraper_node 
SET status='queued' 
WHERE status='error';
```

---

## 🛠 Troubleshooting

**"Missing SUPABASE_URL..."**
- You didn't save the `.env` file correctly, or the keys are empty.

**"Startup check failed"**
- Your `SUPABASE_URL` or `KEY` is wrong. Double-check them.

**"Connection Error" or "Timeout"**
- The `EXTERNAL_API_URL` might be down or unreachable. Ensure your extraction service is running.
