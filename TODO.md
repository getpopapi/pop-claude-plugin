# POP Claude plugin: release handoff

Last updated: 2026-12-17

## State

- Plugin 2.1.0, built from pop-mcp 2.1.0 (see `references/pop-mcp/SNAPSHOT.md`).
- The mandatory updates listed here in May are done: `/sdi/` endpoints and KSeF support.
- The 5 `pop_onboarding_*` tools are left out on purpose (see `scripts/stdio.ts`). Review them in pop-mcp before adding them back.
- Claude Code only: the server is local and needs a license key. Chat ignores local servers, and Cowork does not ask for settings. To reach them, the remote server at mcp.popapi.io would need OAuth.
- Known pop-mcp issues to fix there: the schema refuses the 6-character Public Administration code (`FPA12`), and the README says that KSeF always needs `nature`, while the API rejects `N1` and `N2.1`.
- Corrected in `scripts/corrections.ts`, to move to pop-mcp:
  - Credit notes lost the original invoice in every format (the SdI XML had an empty `DatiFattureCollegate`), because the API reads `connected_invoice_data` as one object while the schema only accepts a list.
  - PDF, HTML and ZUGFeRD pages did not show the customer, because the API reads `pdf.billing` and `pdf.shipping` (one object each) while the schema only accepts lists in `pdf.head`.
  - `pop_create_pdf_invoice` returned a damaged PDF, because `src/client.ts` reads the binary answer as text.
  - `send_email: false` was ignored: the API sends the email whenever `pdf.email_invoice` is present.
  - `pop_get_invoice_status` always said that there were no notifications, because the API returns them in `data["hydra:member"]`.
  - The tool descriptions offered Public Administration invoices and SdI status names that do not work.
- Tested on staging on 2026-12-16 and 2026-12-17, in the sandbox. Italian account: SdI invoices and credit notes, ZUGFeRD, PDF file, HTML invoice, document verification and retrieval, and the SdI status of delivered and rejected invoices (simulated by the sandbox). Belgian account: Peppol invoices and credit notes, and retrieval. Neither account can open the documents of the other. Not tested: KSeF (needs a Polish account), a real PDF email, a connected Zoho account, and a successful legal preservation.
- Integration names: the tools accept `sdi`, `peppol` and `ksef` as well as the older `*-via-pop` names. pop-mcp still sends the older names for `submit_to_sdi` and `submit_to_peppol`, and accepts only `pop-to-webhook` for webhooks. Change this in pop-mcp first, then refresh the snapshot.

## Submit to the Claude directory

Submissions moved from the Claude Console to claude.ai.

1. Run the rebuild and validation commands in the README, and test with a real license key on staging.
2. Merge to `main` and check that the repository is public.
3. Withdraw the old submission at https://platform.claude.com/plugins/submissions
4. At https://claude.ai/directory/manage select **Submit new**, then **Plugin bundle**, and enter `getpopapi/pop-claude-plugin`. Select **Validate**.
5. Answer the data handling questions, add the contact email and submit.

The name, description and icon come from this repository. The portal reads the icon only the first time the plugin is saved or submitted.

Expect a review by a person: `server/pop-mcp-server.js` is larger than 256 KB and is run with `node`, and both are always held for a reviewer. Anthropic's policy also asks for a test account with sample data. Use a dedicated staging account and never commit its key.

## Docs

- Submit: https://claude.com/docs/plugins/submit
- Checklist: https://claude.com/docs/plugins/pre-submission-checklist
- Policy: https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy
