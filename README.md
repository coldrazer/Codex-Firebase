# Codex Firebase

A local Codex MCP plugin for Firebase. It lets Codex use your authenticated
Firebase CLI or Google credentials to:

- check Firebase CLI auth
- list Firebase projects
- deploy Firestore security rules
- read Firestore documents
- query Firestore collections

This plugin does not include credentials and does not connect to Firebase by
itself. It runs locally on your machine and uses the auth state you configure.

## Requirements

- Codex desktop or Codex CLI with local plugin support
- Node.js 20 or newer
- Firebase CLI:

```bash
npm install -g firebase-tools
```

## Quick Install For Codex

Clone this repo into your local plugins folder:

```bash
mkdir -p ~/plugins
git clone https://github.com/coldrazer/Codex-Firebase.git ~/plugins/firebase-console
```

Add it to your personal Codex plugin marketplace:

```bash
~/plugins/firebase-console/scripts/install-personal-marketplace.sh
```

Install it in Codex:

```bash
codex plugin add firebase-console@personal
```

Start a new Codex thread after installing so the MCP tools load.

## Authenticate Firebase

Log in to Firebase on the same Mac where Codex is running:

```bash
firebase login
firebase projects:list
```

If browser callback login fails, use the no-localhost flow:

```bash
firebase login --reauth --no-localhost
```

If you see repeated auth-code failures with a very new Homebrew Node version,
run Firebase CLI with a stable Node runtime. For example:

```bash
/path/to/node /opt/homebrew/lib/node_modules/firebase-tools/lib/bin/firebase.js login --reauth --no-localhost
```

## Configure Defaults

The tools accept `projectId` and `projectDir` arguments. You can also set
defaults in `.mcp.json` after cloning:

```json
{
  "mcpServers": {
    "firebase-console": {
      "command": "node",
      "args": ["./mcp/firebase-console-server.mjs"],
      "env": {
        "FIREBASE_DEFAULT_PROJECT": "your-project-id",
        "FIREBASE_DEFAULT_PROJECT_DIR": "/absolute/path/to/your/firebase/app"
      }
    }
  }
}
```

`FIREBASE_DEFAULT_PROJECT_DIR` should point to the folder that contains
`firebase.json`.

## Available MCP Tools

| Tool | Purpose |
| --- | --- |
| `firebase_check_cli` | Check Firebase CLI availability and auth. |
| `firebase_list_projects` | List Firebase projects visible to your account. |
| `firebase_deploy_firestore_rules` | Deploy Firestore rules from a Firebase app directory. |
| `firestore_get_document` | Read a Firestore document with REST API credentials. |
| `firestore_query_collection` | List documents in a Firestore collection. |

## Example Prompts

```text
Use Firebase Console to check my Firebase CLI auth.
```

```text
Use Firebase Console to deploy Firestore rules for project my-project from /Users/me/app.
```

```text
Use Firebase Console to query leaderboards/global/entries in project my-project.
```

## Firestore REST Credentials

The Firestore read/query tools need an OAuth access token. The server checks in
this order:

1. `FIREBASE_ACCESS_TOKEN`
2. `GOOGLE_OAUTH_ACCESS_TOKEN`
3. `gcloud auth application-default print-access-token`
4. `gcloud auth print-access-token`

For local development, this is usually enough:

```bash
gcloud auth application-default login
```

Deploying rules uses Firebase CLI auth, not the Firestore REST token path.

## Security Notes

- Do not commit Firebase tokens, service account JSON files, or `.env` files.
- The plugin can deploy rules and read Firestore data your account can access.
- Keep Firestore rules in your app repo and deploy intentionally.
- Prefer user OAuth or application-default credentials over long-lived tokens.

## Troubleshooting

See [docs/troubleshooting.md](docs/troubleshooting.md).
