# POP plugin for Claude Code

Create and manage electronic invoices with [POP](https://popapi.io) from Claude Code: Italian FatturaPA (SdI), Peppol, Polish KSeF, ZUGFeRD/Factur-X and PDF.

The plugin contains:

- a local MCP server with 11 tools that call the POP Cloud API
- a skill, `pop-invoicing`, that teaches Claude which data each invoice needs and when to ask you before acting

## Requirements

- [Claude Code](https://code.claude.com/docs/en/setup). The tools do not run in Claude chat or Cowork, which cannot ask for the license key or start this server
- Node.js 20 or newer
- A POP account and its license key

### Get your license key

The plugin does not create POP accounts. Without one, do this first:

1. Open [popapi.io/otp-login](https://popapi.io/otp-login/), enter your email address and then the code you receive.
2. Complete the setup on the website.
3. Open **Account > API** on [popapi.io](https://popapi.io/) and copy the license key.

## Settings

Claude Code asks for two settings when you enable the plugin:

| Setting | Meaning |
|---|---|
| POP API key | Your license key. It is stored as a sensitive setting. |
| POP environment | `production` (default) or `staging` |

Some features need a paid POP plan or an integration that is active on your account, such as submission to SdI, Peppol or KSeF, PDF delivery by email, document verification and legal preservation.

## Example prompts

- "Create a FatturaPA invoice for 1,000 EUR plus 22% VAT from Bianchi SRL to Rossi SRL. Only generate the XML, do not submit it."
- "What is the SdI status of the invoice I submitted earlier? The UUID is ..."
- "Create a Peppol invoice for my Belgian customer and show me the data before you send it."
- "Generate a ZUGFeRD invoice for this order for my German customer."

## Tools

### Create invoices

| Tool | What it does |
|---|---|
| `pop_create_sdi_invoice` | Creates FatturaPA XML. Can submit it to SdI, or deliver it to a webhook or to Fatture in Cloud |
| `pop_create_peppol_invoice` | Creates Peppol UBL 2.1 XML. Can submit it to the Peppol network or deliver it to a webhook |
| `pop_create_ksef_invoice` | Creates Polish KSeF FA(3) XML. Can submit it to KSeF |
| `pop_create_zugferd_invoice` | Creates a ZUGFeRD/Factur-X package: PDF, EN16931 XML and hybrid PDF |
| `pop_create_pdf_invoice` | Creates a PDF invoice as a file or a printable HTML version, or emails the PDF to up to 3 recipients |
| `pop_sync_zoho_document` | Sends an invoice or credit note to the Zoho connector of your POP account |

### Check, retrieve and archive

| Tool | What it does |
|---|---|
| `pop_get_invoice_status` | Reads the SdI notifications of a submitted invoice |
| `pop_get_sdi_document` | Retrieves an SdI document |
| `pop_get_peppol_document` | Retrieves a Peppol document |
| `pop_verify_sdi_document` | Validates an SdI XML document without submitting it |
| `pop_preserve_document` | Archives an SdI document in long-term legal storage |

## Limits

- Invoices to the Italian Public Administration (FatturaPA version `FPA12`) are not supported yet.
- A credit note can refer to one original invoice only.
- SdI invoices use the company data registered on your POP account, not a different supplier name in your request.
- The plugin does not create POP accounts.

## Actions with real effects

In `production`, invoices that you submit to SdI, Peppol or KSeF are real fiscal documents. The skill tells Claude to show you the data and get your confirmation before it submits or preserves a document, sends an email or syncs to Zoho. Creating an invoice without submitting it is the default.

## Data and privacy

- The MCP server runs on your computer and connects only to the POP Cloud API at `popapi.io`, or at `staging7.popapi.io` when the environment is `staging`.
- It sends the data needed for the tool you use. Invoices include names, addresses, tax numbers, contact details and, for bank transfers, the IBAN.
- Your license key is sent to the POP API to authenticate the request.
- POP passes the document on when you ask for it: to SdI, Peppol or KSeF, to the email recipients, or to your webhook, Fatture in Cloud or Zoho integration.
- The plugin does not save invoices or keys to files of its own and has no analytics. Tool results become part of your Claude conversation.

POP's handling and retention of data is described in the [POP privacy policy](https://popapi.io/privacy-policy/).

## Troubleshooting

| Problem | What to do |
|---|---|
| The `pop_*` tools do not appear | Use Claude Code, not Claude chat or Cowork. Check that `node --version` shows 20 or newer and that the API key is set, then reload the plugin |
| `unauthorized_license` or `unauthorized_user` | Check the license key under **Account > API** |
| `insufficient_level` | The feature needs a higher POP plan |
| `business_not_registered` | Complete your company data on popapi.io |
| `integration_inactive` | Activate the SdI or Peppol integration on your POP account |
| SdI status `NS` | SdI rejected the invoice. The status shows the error codes: correct the data before you create the invoice again |
| "Nessuna notifica trovata" (no notification found) | SdI has not answered yet. It can take from minutes to hours. Try again later |

## Support

- Documentation: [docs.popapi.io](https://docs.popapi.io/)
- Support tickets: [assistenza.popapi.io](https://assistenza.popapi.io/support/tickets/new)
- Email: [info@popapi.io](mailto:info@popapi.io)

## Development

| Path | Content |
|---|---|
| `references/pop-mcp/` | Source of the MCP server, copied from [getpopapi/pop-mcp](https://github.com/getpopapi/pop-mcp). See its `SNAPSHOT.md` for the version |
| `scripts/stdio.ts` | Start file of the server. It chooses which pop-mcp tools the plugin offers, and also accepts Claude Code versions that use an older MCP protocol |
| `scripts/corrections.ts` | Corrections for the invoice and SdI status tools, until pop-mcp has them |
| `server/pop-mcp-server.js` | The server and its libraries in one readable file, so nothing is downloaded at install time |
| `skills/pop-invoicing/` | The skill |
| `directory/` | The version for Anthropic's plugin directory. It uses POP's online MCP server, because the directory accepts local servers only from Verified organizations |

To rebuild the server after a change in `references/pop-mcp` or `scripts`:

```bash
cd references/pop-mcp
npm ci
npm audit --omit=dev
cd ../..
node scripts/build.mjs
claude plugin validate .
```

Raise `version` in `.claude-plugin/plugin.json` with every release. Never commit license keys or real invoices.

## License

MIT
