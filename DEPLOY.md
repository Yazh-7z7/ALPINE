# Deploying Pragya

```
 Browser ──HTTPS──> Vercel (frontend/)
    │
    └──HTTPS──> api.<ip>.sslip.io  ── Oracle Cloud VM (Docker Compose, deploy/)
                                       ├─ Caddy    automatic HTTPS
                                       ├─ backend  Node API + NLLB translation
                                       ├─ ollama   deepseek-r1:1.5b, embeddinggemma
                                       └─ chroma   vector store
                MongoDB Atlas (free M0)
```

Everything here fits in free tiers. Expect ~45–60 minutes the first time.
Not deployed: **Posters** (needs ComfyUI + GPU) and **voice input** (needs whisper.cpp).
The mobile app (`app/`) runs on-device and is shipped separately with Expo/EAS.

> **Security note:** the API has no login. It is rate-limited per IP, but anyone
> with the URL can use it, and chats are protected only by hard-to-guess IDs.
> Fine for a demo; add authentication before real users.

---

## 1. MongoDB Atlas (database)

1. Sign up at <https://www.mongodb.com/cloud/atlas/register> and create a **free M0** cluster.
2. **Database Access** → add a database user with a password.
3. **Network Access** → add `0.0.0.0/0` (or, after step 2, just your VM's public IP).
4. **Connect → Drivers** → copy the connection string. Put the database name
   `pragya` before the `?`, e.g.
   `mongodb+srv://USER:PASS@cluster0.xxxxx.mongodb.net/pragya?retryWrites=true&w=majority`

## 2. Oracle Cloud VM (backend)

1. Sign up at <https://www.oracle.com/cloud/free/> (a card is required for
   verification; Always Free resources are not charged).
2. **Compute → Instances → Create instance**
   - Image: **Ubuntu 24.04**
   - Shape: **Ampere → VM.Standard.A1.Flex**, **4 OCPUs, 24 GB RAM** (the Always Free maximum)
   - Boot volume: **100 GB**
   - Add your SSH public key (`~/.ssh/id_ed25519.pub`; create one with `ssh-keygen -t ed25519`)
   - If you get **"Out of capacity"**, try another availability domain or retry later.
     Many people find upgrading the account to Pay-As-You-Go makes A1 capacity easier
     to get; Always Free usage still costs nothing.
3. Open the web ports: instance page → **Subnet → Security List → Add Ingress Rules**:
   source `0.0.0.0/0`, TCP, destination ports **80** and **443**.
4. Note the instance's **public IP**.

## 3. Start the backend

```bash
ssh ubuntu@<PUBLIC_IP>
curl -fsSL https://raw.githubusercontent.com/Yazh-7z7/ALPINE/main/deploy/setup-vm.sh | bash
nano ~/ALPINE/deploy/.env       # set MONGODB_URI; leave CORS_ORIGINS for step 4
cd ~/ALPINE/deploy && sudo docker compose up -d --build
```

The setup script installs Docker, opens the VM firewall, adds swap, clones the
repo and pre-fills `API_DOMAIN` as `api.<ip-with-dashes>.sslip.io` (a free
hostname that points at your IP, so HTTPS works without buying a domain).

The first start downloads ~5 GB (Ollama models + translation model). Watch it:

```bash
sudo docker compose logs -f backend ollama-pull
```

When the backend logs `Server running on port 5001`, open
`https://<API_DOMAIN>/` — you should see a JSON welcome message.

## 4. Vercel (frontend)

1. <https://vercel.com/new> → import the **ALPINE** GitHub repo.
2. **Root Directory:** `frontend` (framework is detected as Vite).
3. **Environment Variables:** `VITE_API_URL` = `https://<API_DOMAIN>` (no trailing slash, no `/api`).
4. Deploy, and copy the site URL (e.g. `https://alpine-xyz.vercel.app`).
5. Allow that URL on the backend:
   ```bash
   nano ~/ALPINE/deploy/.env      # CORS_ORIGINS=https://alpine-xyz.vercel.app
   cd ~/ALPINE/deploy && sudo docker compose up -d
   ```

Done — open the Vercel URL, upload a PDF in Chat, and ask about it.

---

## Updating

```bash
cd ~/ALPINE && git pull && cd deploy && sudo docker compose up -d --build
```
The frontend redeploys automatically on every push to `main`.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Browser console: CORS error | `CORS_ORIGINS` must exactly match the Vercel URL (https, no trailing slash); then `docker compose up -d`. |
| `https://<API_DOMAIN>` doesn't load | Ports 80/443 missing in the Oracle Security List, or the VM firewall (re-run `setup-vm.sh`). `docker compose logs caddy` shows certificate errors. |
| "Ollama is not running" | Models still downloading: `docker compose logs ollama-pull`. |
| Translation unavailable | NLLB download failed: `docker compose logs backend`; restart to retry. |
| 429 "Too many requests" | Raise `RATE_LIMIT_PER_MIN` / `AI_RATE_LIMIT_PER_MIN` in `deploy/.env`. |
| Slow answers | Normal on CPU (10–30 s). A bigger VM or a GPU helps. |

Useful commands: `sudo docker compose ps`, `sudo docker compose logs -f backend`,
`sudo docker compose restart backend`.
