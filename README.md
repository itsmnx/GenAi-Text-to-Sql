# GenaiQuery: Text-to-SQL Query Generator

GenaiQuery turns plain-English questions into SQL. It sends the **live database schema** to a Large Language Model (Groq, `openai/gpt-oss-120b`), **checks every generated query against the real database** before showing it, and runs it read-only so you can see the result.

Ask *"find the third highest salary"* and you get the SQL, a plain-English explanation and the result table. Ask *"explain CTE"* and you get an explanation plus a working example on your own tables. Ask about data that does not exist and it says so instead of inventing SQL.

![Dashboard showing the database tables and example questions](dashboard-database.png)

## Features

- **Natural language to SQL:** type a question, or click one of the example questions generated from your tables.
- **Schema grounding:** the real tables, columns and a few sample rows are added to the prompt, so the model only uses what exists.
- **Verification and self-correction:** each query is compiled on the real SQLite database; if it fails (for example, an unknown column), the error goes back to the model to fix, up to 3 attempts.
- **Honest refusals:** if the data is not in the database, you get a clear message listing the available tables.
- **Security:** SQL injection and XSS checks on input; only a single read-only `SELECT` is allowed; internal tables (such as users) cannot be queried.
- **Explanations and concept mode:** every query comes with an explanation; questions like *"explain CTE"* or *"difference between WHERE and HAVING"* get a lesson plus an example on your data.
- **Run Query:** executes the verified SQL read-only and shows the real rows.
- **Model fallback:** if the configured Groq model is retired, the app switches to another Groq model automatically.
- **History and Saved Queries:** past questions per user, and a Save button on every generated query.
- **Login or Guest Mode:** JWT authentication; guests can use everything except history.

![Generated SQL, explanation and query results](query-result.png)

## Architecture

![System architecture of GenaiQuery](architecture.png)

## Workflow

![Workflow of GenaiQuery](workflow.png)

## Tech stack

| Component | Technology |
| --- | --- |
| Frontend | HTML5, CSS3, JavaScript |
| Backend | Python, Flask |
| Database | SQLite |
| AI model | Groq API (`openai/gpt-oss-120b`, automatic fallback models) |
| Query verification | SQLite compile check with a read-only authorizer |
| SQL formatting | sqlparse |
| Authentication | Flask-JWT-Extended |

## Getting started

### 1. Requirements

- Python 3.10 or newer
- A free Groq API key from [console.groq.com](https://console.groq.com/keys)

### 2. Clone the repository

```bash
git clone -b genaiquery-llm-fix https://github.com/itsmnx/GenAi-Text-to-Sql.git
cd GenAi-Text-to-Sql
```

### 3. Create a virtual environment and install dependencies

**Windows (PowerShell)**

```powershell
python -m venv venv
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned
.\venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

**macOS / Linux**

```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

### 4. Add your API key

Copy the example file and edit it:

```bash
# Windows
copy .env.example .env
# macOS / Linux
cp .env.example .env
```

Open `.env` and set at least:

```
GROQ_API_KEY=your-groq-api-key
GROQ_MODEL=openai/gpt-oss-120b
```

`.env` is in `.gitignore`, so your key is never committed.

### 5. Create the demo database (first time only)

```bash
python scripts/setup_demo_db.py
```

This creates `database/company.db` with the app tables (users, history, sessions) and demo data:

| Table | Columns | Rows |
| --- | --- | --- |
| Employee | id, name, salary, department | Rahul 60000 IT · Aman 45000 HR · Riya 80000 IT · Neha 65000 Finance |
| Students | id, name, cgpa | Ankit 9.2 · Priya 8.9 · Karan 9.5 |
| customers | id, name, email, city, country | 7 sample customers |

Running it again is safe; existing data is kept.

### 6. Run the app

```bash
python app.py
```

Open **http://127.0.0.1:5000** in your browser. Register an account, or continue as a guest.

## Try these questions

| Ask | Expected result |
| --- | --- |
| Find the second highest salary in Employee | 65000 |
| Employees earning more than their department's average | Riya |
| Average salary for each department | IT 70000, Finance 65000, HR 45000 |
| Rank employees by salary within their department | IT: Riya 1, Rahul 2 · HR: Aman 1 · Finance: Neha 1 |
| Students with CGPA above the class average | Karan |
| Explain CTE | explanation + an example query run on Employee |
| Show orders placed last month | "not in the database" message |
| Delete all HR employees | blocked |

Click **Run Query** under any generated SQL to see the real rows.

## Using your own data

Add tables to `database/company.db` (with DB Browser for SQLite, or any SQLite tool). They appear in the dashboard automatically, with their own example questions; no code changes or retraining needed.

## Testing

With the app running (`python app.py`) in one terminal, run in another:

```bash
python test_all.py               # authentication, query generation, security, status, history
python test_script_security.py   # injection and XSS attempts are blocked, safe queries pass
python -m pytest tests/test_groq.py
```

**Model fallback test:** set `GROQ_MODEL=llama-3.3-70b-versatile` (a retired model) in `.env`, restart the app and ask any question. The terminal shows the switch to `openai/gpt-oss-120b` and the answer still appears. Set it back afterwards.

## API endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/query` | question → verified SQL, explanation (or concept answer) |
| POST | `/api/execute` | run a SELECT read-only and return rows |
| GET | `/api/schema/preview` | tables, sample rows and example questions |
| GET | `/api/schema` | tables and columns the generator may use |
| GET | `/api/history` | the logged-in user's past queries (JWT required) |
| POST | `/api/register`, `/api/login` | authentication |
| GET | `/api/groq/status`, `/api/status` | configuration and health |

## Project structure

```
agents/             groq_agent.py (LLM generation + repair loop), security, explanation, optimizer agents
routes/             query, auth, history, data and page routes
utils/db_schema.py  live schema, query verification and read-only execution
database/           SQLite helpers; company.db is created by the setup script
scripts/            setup_demo_db.py
static/, templates/ frontend
tests/              unit tests
```

## Troubleshooting

- **"SQL generator unavailable":** check `GROQ_API_KEY` in `.env` and your internet connection, then restart the app. On the free tier, wait a minute if you hit the rate limit.
- **"model does not exist":** Groq retires models from time to time; set `GROQ_MODEL` to a current model from the Groq console.
- **Page looks old after an update:** press Ctrl+F5 to reload the JavaScript and CSS.
- **No tables on the dashboard:** run `python scripts/setup_demo_db.py`.

## Limitations

- Needs internet access to the Groq API.
- Each question is answered on its own; follow-ups such as "explain it" do not yet use the previous answer.
- Works with SQLite databases only.
