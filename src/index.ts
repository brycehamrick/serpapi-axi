import { runAxiCli } from "axi-sdk-js";
import type { AxiRenderable } from "./lib/output.js";
import { VERSION } from "./version.js";
import { getCommandContext, type CommandContext } from "./context.js";
import { homeCommand } from "./commands/home.js";
import { accountCommand, ACCOUNT_HELP } from "./commands/account.js";
import { archiveCommand, ARCHIVE_HELP } from "./commands/archive.js";
import { searchCommand, SEARCH_HELP } from "./commands/search.js";
import { extractCommand, EXTRACT_HELP } from "./commands/extract.js";
import { mapCommand, MAP_HELP } from "./commands/map.js";
import { crawlCommand, CRAWL_HELP } from "./commands/crawl.js";
import { imageCommand, IMAGE_HELP } from "./commands/image.js";
import { locationsCommand, LOCATIONS_HELP } from "./commands/locations.js";
import { loginCommand, LOGIN_HELP } from "./commands/login.js";
import { completionCommand, COMPLETION_HELP } from "./commands/completion.js";
import { versionCommand, VERSION_HELP } from "./commands/version.js";
import { rawCommand, RAW_HELP } from "./commands/raw.js";

export const DESCRIPTION =
  "AXI-compliant wrapper around the official serpapi-cli - search any SerpApi engine, extract/map/crawl web pages, look up locations, upload images for Google Lens, read archives, and check account quota";

export const COMMAND_HELP: Record<string, string> = {
  account: ACCOUNT_HELP,
  archive: ARCHIVE_HELP,
  search: SEARCH_HELP,
  extract: EXTRACT_HELP,
  map: MAP_HELP,
  crawl: CRAWL_HELP,
  image: IMAGE_HELP,
  locations: LOCATIONS_HELP,
  login: LOGIN_HELP,
  completion: COMPLETION_HELP,
  version: VERSION_HELP,
  raw: RAW_HELP,
};

export const COMMAND_NAMES = Object.keys(COMMAND_HELP);

const TOP_LEVEL_HELP = `serpapi-axi - ${DESCRIPTION}

commands:
  account                 show plan, usage, and searches left (free)
  archive <id>            fetch an earlier or async search by ID (free)
  search ...              run a search with any SerpApi engine
  extract <url>           extract a web page as JSON, Markdown, or HTML
  map <url>               list a website's URLs (extract mode=map)
  crawl <url>             crawl and extract linked pages (extract mode=crawl)
  image <file|->          upload an image for Google Lens (alias: upload-image)
  locations <query>       find canonical location names (free, no API key)
  login --stdin --confirm save API key to serpapi-cli config
  completion <shell>      generate shell autocompletion script
  version                 print serpapi-axi and serpapi-cli versions
  raw ...                 pass-through escape hatch to serpapi-cli

global flags: --help, -v/--version, update (self-update)

prerequisites:
  - Install serpapi-cli: brew install serpapi/tap/serpapi
  - Authenticate with \`serpapi login\` or set SERPAPI_KEY (or SERPAPI_API_KEY).

run \`serpapi-axi <command> --help\` for a command reference.`;

type Command = (args: string[], ctx: CommandContext) => Promise<AxiRenderable>;

function withContext(command: Command): (args: string[]) => Promise<AxiRenderable> {
  return (args: string[]) => command(args, getCommandContext());
}

export async function main(): Promise<void> {
  await runAxiCli({
    description: DESCRIPTION,
    version: VERSION,
    topLevelHelp: TOP_LEVEL_HELP,
    getCommandHelp: (command: string) =>
      COMMAND_HELP[command === "upload-image" ? "image" : command] ?? null,
    home: withContext(homeCommand),
    commands: {
      account: withContext(accountCommand),
      archive: withContext(archiveCommand),
      search: withContext(searchCommand),
      extract: withContext(extractCommand),
      map: withContext(mapCommand),
      crawl: withContext(crawlCommand),
      image: withContext(imageCommand),
      "upload-image": withContext(imageCommand),
      locations: withContext(locationsCommand),
      login: withContext(loginCommand),
      completion: withContext(completionCommand),
      version: withContext(versionCommand),
      raw: withContext(rawCommand),
    },
  });
}

// Direct execution (node dist/index.js) instead of the bin wrapper.
if (process.argv[1]?.endsWith("index.js")) {
  await main();
}
