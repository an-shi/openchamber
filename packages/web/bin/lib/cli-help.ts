import { DEFAULT_PORT } from './cli-args.js';

export function showStartupHelp() {
  console.log(`
 OpenChamber Startup Commands

USAGE:
  openchamber startup <SUBCOMMAND> [OPTIONS]

SUBCOMMANDS:
  status      Show startup integration status
  enable      Install and start native user startup integration
  disable     Stop and remove native user startup integration

OPTIONS:
  -p, --port              Web server port used by startup service
  --host                  Bind address used by startup service
  --ui-password           Protect browser UI with single password
  --api-only              Start API routes only, without serving browser UI assets
  --no-env-snapshot       Do not save current environment for startup service
  --json                  Output machine-readable JSON
  -q, --quiet             Suppress non-essential output

EXAMPLES:
  openchamber startup enable
  openchamber startup enable --port 3000
  openchamber startup enable --port 3000 --api-only --host 0.0.0.0
  openchamber startup status --json
`);
}

export function showHostHelp() {
  console.log(`
 OpenChamber host

Starts OpenChamber here (as the startup service when the system has one),
signs it in to your account with a code you approve in any browser, adds it
to your account storage, and syncs your settings, library and keys. Logins
that are not copied between machines are listed at the end.

USAGE:
  openchamber host [OPTIONS]

OPTIONS:
  -p, --port <port>          Port for OpenChamber here (default: ${DEFAULT_PORT})
  --invite <code|link>       Join with an invitation from "Add a device to this account" on the Account page
  --first-sync <account|local>  Which copy wins where this machine already has data (default: account)
  --no-startup               Do not set up the startup service
  --json                     One JSON line per step, then the result
  -q, --quiet                Codes and links only, one per line
`);
}

export function showConnectUrlHelp() {
  console.log(`
 OpenChamber Connect URL

USAGE:
  openchamber connect-url [OPTIONS]

DESCRIPTION:
  Generate an openchamber:// connection link for adding this server to another
  OpenChamber app. If no server is running on the selected port, it starts one.

OPTIONS:
  -p, --port <port>       Server port to use or start (default: ${DEFAULT_PORT})
  --host <address>        Bind address when starting the server
  --hostname <address>    Alias for --host
  --lan                   Bind to 0.0.0.0 for LAN access when starting
  --server <url>          Public URL saved into the connection link
  --server-url <url>      Alias for --server
  --relay                 Also include the end-to-end-encrypted relay transport
                          so the link works away from the local network. The
                          device prefers the direct connection when reachable;
                          the instance brings the relay up on its own. Set
                          OPENCHAMBER_RELAY_URL to use a self-hosted relay.
  --name <label>          Label saved with the remote client token
  --kind hub              A link for another OpenChamber that adds this
                          computer as one of its machines. Never starts a server.
  --ui-password <value>   Protect browser access when UI routes are enabled
  --api-only              Start in headless/API-only mode when starting
  --qr                    Print a QR code for the connection link
  --json                  Output machine-readable JSON
  -q, --quiet             Print only the connection link
  -h, --help              Show this help

EXAMPLES:
  openchamber connect-url --port 3000 --qr
  openchamber connect-url --port 3000 --api-only --lan --server http://workstation.local:3000 --qr
  openchamber connect-url --server https://openchamber.example.com --name Workstation
  openchamber connect-url --relay --name "My laptop"
`);
}

export function showControlHelp() {
  console.log(`
 OpenChamber Control Commands

USAGE:
  openchamber control list [prefix] [--json]
  openchamber control call <action> [--input <json> | --input-stdin] [--json]
  openchamber <COMMAND> [OPTIONS]

Pass one JSON object. Use --input-stdin for prompts and multiline text.
The list shows CLI actions and input fields. The server checks access.

COMMANDS:
  status                         Show running OpenChamber runtimes
  session                        Create, inspect, and read sessions
  models                         Show default and favorite models
  projects                       Show configured projects and IDs
  schedule                       Manage scheduled tasks
  tunnel                         Inspect tunnel status/readiness
  logs                           Tail logs for CLI-managed runtimes

DETAILED HELP:
  openchamber session --help     Show session creation, status, and message options
  openchamber models --help      Show model defaults and favorites help
  openchamber projects --help    Show project list help
  openchamber schedule --help    Show scheduled task actions and schedule options
  openchamber tunnel help        Show tunnel lifecycle/status commands
  openchamber status --help      Show runtime status options

COMMON OPTIONS:
  --json                         Output machine-readable JSON
  -q, --quiet                    Print minimal output
  -p, --port <port>              Target a specific OpenChamber runtime
  --ui-password <password>       Authenticate to a password-protected runtime

EXAMPLES:
  openchamber control list session --json
  openchamber control call models.list --json
  openchamber control call session.list --input '{"limit":3,"withStatus":true}' --json
  openchamber status
  openchamber models
  openchamber projects
  openchamber session --help
  openchamber schedule --help
`);
}
