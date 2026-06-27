# Troubleshooting

## `Failed to authenticate, have you run firebase login?`

Run:

```bash
firebase login
firebase projects:list
```

If the browser callback does not complete, use:

```bash
firebase login --reauth --no-localhost
```

Copy the long authorization code that starts with `4/`, not the short session
ID.

## Auth Codes Keep Failing

Some Firebase CLI installs can be sensitive to very new Node versions. Check:

```bash
node --version
firebase --version
which firebase
```

If the Firebase CLI is using a bleeding-edge Node runtime, run it with a stable
Node version and set the same runtime in `.mcp.json`:

```json
{
  "mcpServers": {
    "firebase-console": {
      "command": "node",
      "args": ["./mcp/firebase-console-server.mjs"],
      "env": {
        "FIREBASE_NODE_BIN": "/absolute/path/to/node",
        "FIREBASE_CLI_JS": "/opt/homebrew/lib/node_modules/firebase-tools/lib/bin/firebase.js"
      }
    }
  }
}
```

## `Not in a Firebase app directory`

Deploys must run from a directory containing `firebase.json`, or you must pass
`projectDir` to `firebase_deploy_firestore_rules`.

Example prompt:

```text
Use Firebase Console to deploy Firestore rules for project my-project from /Users/me/my-app.
```

## Firestore REST Reads Fail

The document and collection read tools need Google OAuth credentials. Run:

```bash
gcloud auth application-default login
```

Or set one of these environment variables in `.mcp.json`:

- `FIREBASE_ACCESS_TOKEN`
- `GOOGLE_OAUTH_ACCESS_TOKEN`

Avoid committing tokens or service account files.
