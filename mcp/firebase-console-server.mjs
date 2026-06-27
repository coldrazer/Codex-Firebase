#!/usr/bin/env node

import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import process from "node:process";

const serverInfo = {
  name: "firebase-console",
  version: "0.1.0",
};

const defaultProject = process.env.FIREBASE_DEFAULT_PROJECT || "";
const defaultProjectDir = process.env.FIREBASE_DEFAULT_PROJECT_DIR || process.cwd();
const firebaseCliBin = process.env.FIREBASE_CLI_BIN || "firebase";
const firebaseNodeBin = process.env.FIREBASE_NODE_BIN || "node";
const firebaseCliJs = process.env.FIREBASE_CLI_JS || "";

const tools = [
  {
    name: "firebase_check_cli",
    description: "Check whether firebase-tools is installed and whether the local Firebase CLI can list projects.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "firebase_list_projects",
    description: "List Firebase projects visible to the locally authenticated Firebase CLI account.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "firebase_deploy_firestore_rules",
    description: "Deploy Firestore security rules using firebase-tools from a Firebase project directory.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: {
          type: "string",
          description: "Firebase project ID. Defaults to FIREBASE_DEFAULT_PROJECT.",
        },
        projectDir: {
          type: "string",
          description: "Directory containing firebase.json. Defaults to FIREBASE_DEFAULT_PROJECT_DIR.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "firestore_get_document",
    description: "Read a Firestore document through the Firestore REST API using an OAuth access token.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: {
          type: "string",
          description: "Firebase/GCP project ID. Defaults to FIREBASE_DEFAULT_PROJECT.",
        },
        databaseId: {
          type: "string",
          description: "Firestore database ID. Defaults to (default).",
        },
        documentPath: {
          type: "string",
          description: "Document path, such as leaderboards/global/entries/USER_ID.",
        },
      },
      required: ["documentPath"],
      additionalProperties: false,
    },
  },
  {
    name: "firestore_query_collection",
    description: "List documents in a Firestore collection through the Firestore REST API.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: {
          type: "string",
          description: "Firebase/GCP project ID. Defaults to FIREBASE_DEFAULT_PROJECT.",
        },
        databaseId: {
          type: "string",
          description: "Firestore database ID. Defaults to (default).",
        },
        collectionPath: {
          type: "string",
          description: "Collection path, such as leaderboards/global/entries.",
        },
        pageSize: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          description: "Maximum number of documents to return. Defaults to 25.",
        },
      },
      required: ["collectionPath"],
      additionalProperties: false,
    },
  },
];

let inputBuffer = "";

process.stdin.setEncoding("utf8");
process.stdin.on("data", chunk => {
  inputBuffer += chunk;
  let newlineIndex;
  while ((newlineIndex = inputBuffer.indexOf("\n")) >= 0) {
    const line = inputBuffer.slice(0, newlineIndex).trim();
    inputBuffer = inputBuffer.slice(newlineIndex + 1);
    if (line) {
      void handleLine(line);
    }
  }
});

async function handleLine(line) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }

  if (!("id" in message)) {
    return;
  }

  try {
    if (message.method === "initialize") {
      respond(message.id, {
        protocolVersion: message.params?.protocolVersion || "2024-11-05",
        capabilities: { tools: {} },
        serverInfo,
      });
      return;
    }

    if (message.method === "tools/list") {
      respond(message.id, { tools });
      return;
    }

    if (message.method === "tools/call") {
      const name = message.params?.name;
      const args = message.params?.arguments || {};
      const result = await callTool(name, args);
      respond(message.id, {
        content: [{ type: "text", text: result }],
      });
      return;
    }

    respondError(message.id, -32601, `Unsupported method: ${message.method}`);
  } catch (error) {
    respondError(message.id, -32000, error instanceof Error ? error.message : String(error));
  }
}

async function callTool(name, args) {
  switch (name) {
    case "firebase_check_cli":
      return checkFirebaseCli();
    case "firebase_list_projects":
      return listFirebaseProjects();
    case "firebase_deploy_firestore_rules":
      return deployFirestoreRules(args);
    case "firestore_get_document":
      return getFirestoreDocument(args);
    case "firestore_query_collection":
      return queryFirestoreCollection(args);
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

async function checkFirebaseCli() {
  const version = await runFirebase(["--version"], { allowFailure: true });
  if (version.code !== 0) {
    return [
      "firebase-tools is not available.",
      "Install it with: npm install -g firebase-tools",
      "Then authenticate with: firebase login",
      "If you need a custom runtime, set FIREBASE_NODE_BIN and FIREBASE_CLI_JS in .mcp.json.",
    ].join("\n");
  }

  const projects = await runFirebase(["projects:list", "--json"], { allowFailure: true });
  return JSON.stringify(
    {
      firebaseToolsVersion: version.stdout.trim(),
      canListProjects: projects.code === 0,
      projectsListError: projects.code === 0 ? null : trimOutput(projects.stderr || projects.stdout),
    },
    null,
    2,
  );
}

async function listFirebaseProjects() {
  const result = await runFirebase(["projects:list", "--json"]);
  return result.stdout || result.stderr;
}

async function deployFirestoreRules(args) {
  const projectId = requireProjectId(args.projectId);
  const projectDir = args.projectDir || defaultProjectDir;
  const result = await runFirebase(
    ["deploy", "--only", "firestore:rules", "--project", projectId, "--json"],
    { cwd: projectDir },
  );
  return result.stdout || result.stderr || `Deployed Firestore rules for ${projectId}.`;
}

async function getFirestoreDocument(args) {
  const projectId = requireProjectId(args.projectId);
  const databaseId = args.databaseId || "(default)";
  const documentPath = normalizeFirestorePath(args.documentPath, "documentPath");
  const token = await getAccessToken();
  const url = firestoreDocumentUrl(projectId, databaseId, documentPath);
  return fetchJson(url, token);
}

async function queryFirestoreCollection(args) {
  const projectId = requireProjectId(args.projectId);
  const databaseId = args.databaseId || "(default)";
  const collectionPath = normalizeFirestorePath(args.collectionPath, "collectionPath");
  const pageSize = Math.min(Math.max(Number(args.pageSize || 25), 1), 100);
  const token = await getAccessToken();
  const url = `${firestoreDocumentUrl(projectId, databaseId, collectionPath)}?pageSize=${pageSize}`;
  return fetchJson(url, token);
}

function requireProjectId(projectId) {
  const resolved = projectId || defaultProject;
  if (!resolved) {
    throw new Error("Missing projectId and FIREBASE_DEFAULT_PROJECT is not set.");
  }
  return resolved;
}

function normalizeFirestorePath(value, label) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${label} must be a non-empty string.`);
  }
  return value.replace(/^\/+|\/+$/g, "");
}

function firestoreDocumentUrl(projectId, databaseId, path) {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/${path}`;
}

async function getAccessToken() {
  if (process.env.FIREBASE_ACCESS_TOKEN) {
    return process.env.FIREBASE_ACCESS_TOKEN;
  }
  if (process.env.GOOGLE_OAUTH_ACCESS_TOKEN) {
    return process.env.GOOGLE_OAUTH_ACCESS_TOKEN;
  }

  const adc = await runCommand("gcloud", ["auth", "application-default", "print-access-token"], { allowFailure: true });
  if (adc.code === 0 && adc.stdout.trim()) {
    return adc.stdout.trim();
  }

  const user = await runCommand("gcloud", ["auth", "print-access-token"], { allowFailure: true });
  if (user.code === 0 && user.stdout.trim()) {
    return user.stdout.trim();
  }

  throw new Error(
    "No OAuth token found. Set FIREBASE_ACCESS_TOKEN, set GOOGLE_OAUTH_ACCESS_TOKEN, or run gcloud auth application-default login.",
  );
}

async function fetchJson(url, token) {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Firestore REST request failed (${response.status}): ${text}`);
  }
  return text || "{}";
}

function runFirebase(args, options = {}) {
  if (firebaseCliJs) {
    return runCommand(firebaseNodeBin, [firebaseCliJs, ...args], options);
  }
  return runCommand(firebaseCliBin, args, options);
}

function runCommand(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd || process.cwd(),
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", chunk => {
      stderr += chunk.toString();
    });
    child.on("error", error => {
      if (options.allowFailure) {
        resolve({ code: 127, stdout, stderr: error.message });
      } else {
        reject(error);
      }
    });
    child.on("close", code => {
      const result = { code: code ?? 0, stdout, stderr };
      if (result.code !== 0 && !options.allowFailure) {
        reject(new Error(trimOutput(stderr || stdout) || `${command} exited with ${result.code}`));
      } else {
        resolve(result);
      }
    });
  });
}

function trimOutput(value) {
  return value.trim().slice(0, 4000);
}

function respond(id, result) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`);
}

function respondError(id, code, message) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, error: { code, message, data: { traceId: randomUUID() } } })}\n`);
}
