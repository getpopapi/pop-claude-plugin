---
name: pop-invoicing
description: Use POP Cloud API tools to create, validate, submit, retrieve, or preserve electronic invoices - Italian SdI/FatturaPA, Peppol, Polish KSeF, ZUGFeRD/Factur-X and PDF - or to sync them to Zoho.
---

# POP Invoicing

Use this skill when the user wants to work with invoices through POP.

## If the `pop_*` tools are missing

The tools run in Claude Code and need a POP license key in the plugin settings and an internet connection. If they are not available, say so and do not pretend that an invoice was created.

## Choose the tool

| The user needs | Tool |
|---|---|
| Italian e-invoice (FatturaPA, SdI) | `pop_create_sdi_invoice` |
| Cross-border or B2B e-invoice on the Peppol network | `pop_create_peppol_invoice` |
| Polish e-invoice (KSeF) | `pop_create_ksef_invoice` |
| ZUGFeRD or Factur-X (PDF with embedded XML) | `pop_create_zugferd_invoice` |
| PDF invoice, as a file, by email or as a printable HTML version | `pop_create_pdf_invoice` |
| Invoice or credit note in Zoho Books/Invoice | `pop_sync_zoho_document` |

If the format is not clear from the request, ask.

## Confirm before acting

Generating a document without submitting it is the default. Before you do any of the actions below, show the user a short summary (supplier, customer, number, date, lines, VAT, total, destination), then stop and wait for a clear yes:

- submit to SdI, Peppol or KSeF, or deliver through any other `integration`
- email a PDF
- sync to Zoho
- preserve a document

This also applies when the user asked for the action directly. "Create and submit this invoice" is the request, not the confirmation: the confirmation is the user's reply after seeing your summary. In the same summary, list every value that you filled in yourself.

POP uses the supplier data registered on the account for SdI invoices, such as the company name, even when the request contains something else. Say this in the summary. If you generated the XML first, compare its supplier with the user's data and report any difference.

A submitted invoice is a real fiscal document in `production`. Never submit the same invoice again after a timeout or an unclear error: check its status first, or ask the user.

## Collect the data

- Supplier: legal name, VAT or tax ID, address, tax regime, phone and email.
- Customer: legal name, customer type, VAT or fiscal code, address, and SDI code when applicable.
- Invoice: type, date, number, currency, line items, VAT rates, totals, and payment details.
- Submission: whether to generate only or submit.

Never invent fiscal identifiers. Ask for missing VAT numbers, fiscal codes, SDI codes, exemption codes, IBANs or addresses.

## Rules for every format

- Credit notes use `type` `credit_note` and `doc_type` `TD04`, and need `connected_invoice_data` with the number and date of the original invoice. Ask for them when they are missing. POP accepts one original invoice for each credit note.
- For bank transfer (`MP05`), include beneficiary, financial institution and IBAN.
- Write quantities and amounts with two decimals, such as `1.00`.
- For a test, set `environment` to `sandbox`. POP then adds `SANDBOX-` to the invoice number. SdI allows at most 20 characters, so in `sandbox` use a number of at most 12; a longer one fails with `XML not valid`. Emails are sent for real even in `sandbox`.
- If the API returns an error, explain it to the user and ask how to proceed.

## Italy (SdI)

- For private customers without an SDI code, use `sdi_type` `0000000` and include `tax_id_code`.
- Use version `FPR12`.
- Invoices to the Public Administration (`FPA12`) are not supported yet, because the tool refuses the 6-character office code. Tell the user. Never pad or change the code to make it fit.
- When the VAT rate is `0`, the `nature` code is required.
- Submit with `submit_to_sdi`. Then use `pop_get_invoice_status` with the returned UUID. SdI can take from minutes to hours. Right after a submission, a 404 error with "Nessuna notifica trovata" means that there is no answer from SdI yet, not that the invoice failed. Never submit it again because of this.
- Status `NS` means that SdI rejected the invoice. Show the user the errors in `lista_errori` and ask how to proceed. `RC` means delivered, and `MC` accepted but not delivered.
- Use `pop_verify_sdi_document` to check an XML document before submission.
- Preserve a document only when its SdI status is `RC` or `MC`, never for `NS`, `EC`, `SE` or `DT`.

## Peppol

- The customer must be `company` or `freelance`, not a private individual, and needs a Peppol participant ID.
- Include `purchase_order_data` with the buyer's order reference. Peppol refuses an invoice without a reference, so ask for it.
- `nature` is the VAT exemption code, such as `VATEX-EU-G` or `VATEX-EU-IC`. It comes from the user: never choose it, infer it or change it, and ask when it is missing.
- `VATEX-EU-IC` also needs `country` inside `delivery_data` (2-letter code, country only). Ask for it. `date` inside `delivery_data` is optional.
- A credit note repeats the `delivery_data` of the invoice it reverses.
- Never retry a rejected invoice with a different exemption code.
- To retrieve a document with `pop_get_peppol_document`, set `zone` to `BE` when the supplier is Belgian, and `type` to `credit-note` for a credit note. A 404 error can mean that one of these is missing.

## Poland (KSeF)

- The supplier must be Polish: `country_id` `PL` and a 10-digit NIP.
- The customer must be `company` or `freelance`.
- `nature` depends on the tax treatment. Ask the user for the treatment when VAT is zero, never guess it:

| Tax treatment | `nature` | Other fields |
|---|---|---|
| Normal VAT, rate above 0 | leave it out | |
| VAT exempt | `N4` | rate `0.00`, legal reference in `ref_normative` |
| Reverse charge | `N6.1` | rate `0.00` |
| 0% supply to an EU company | `N3.2` | rate `0.00`, `vies` true |
| 0% export outside the EU | `N3.1` | rate `0.00` |

- Other codes, such as `N1`, `N2.1`, `N5` and `N7`, are not supported for KSeF.
- Only these payment methods are accepted: `MP01`, `MP02`, `MP05` and `MP08`.
- To submit, set `integration` to `{ "use": "ksef", "action": "create" }`. The supplier must already be enrolled for KSeF in the POP dashboard. Leave `integration` out to only generate the XML.

## Italian fields in KSeF and ZUGFeRD

The tools ask for some Italian fields for these formats too. Fill them without asking the user: `version` and `transmitter_format` `FPR12`, `sdi_type` and `sdi_code` `0000000`, the supplier as transmitter, and `doc_type` `TD01` for an invoice or `TD04` for a credit note.

## ZUGFeRD / Factur-X

- The tool only generates documents. There is no submission.
- The result has three Base64 files: PDF, XML and hybrid PDF. Offer to save them as files instead of printing the Base64 text.

## PDF

- The result is a PDF file. Copy it to the place the user wants and tell them where it is.
- Set `invoice_html` to `"true"` to get an HTML version that the user can print.
- Put the PDF settings in the `pdf` object inside `data`. Its `head` object holds the addresses: give one in the `billing` list and, if needed, one in the `shipping` list. With an empty `billing` list, the page shows the customer from `transferee_client`.
- To email the PDF, set `send_email` to true and put the recipients in the `to` list of `email_invoice`, inside the same `pdf` object. Do this only when the user confirmed the email. Without `send_email`, nothing is sent and the PDF comes back as a file.
- Email delivery supports up to 3 recipients and needs a paid plan.

## Zoho

- The Zoho connector must be active on the POP account. Leave `check_connector_status` on.

## No POP account or license key

These tools cannot create or set up a POP account. Tell the user to:

1. Sign up on the POP website and complete the setup there.
2. Copy the license key from **Account > API** on the POP website and enter it in the plugin settings.

Never ask the user to paste a license key, a one-time code or a password in the conversation.
