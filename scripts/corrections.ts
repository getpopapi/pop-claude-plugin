// Corrections for the invoice tools of pop-mcp. They belong in pop-mcp: remove each
// one here when pop-mcp has it.
// - Credit notes: the API reads data.connected_invoice_data as one object. The
//   pop-mcp schema only accepts a list, so the original invoice was lost.
// - PDF, HTML and ZUGFeRD pages: the API reads the customer from data.pdf.billing
//   and data.pdf.shipping, each one object. The pop-mcp schema only accepts lists,
//   inside data.pdf.head. The supplier's address is also filled in when missing.
// - PDF file: the API answers /create-pdf with a binary file. pop-mcp reads it as
//   text, which damages it.
// - PDF email: the API sends it whenever data.pdf.email_invoice is present. Here it
//   is sent only when send_email is true.
import axios, { AxiosError } from "axios";
import type { McpServer } from "@modelcontextprotocol/server";
import { handleApiError } from "../references/pop-mcp/src/client.js";
import { API_BASE_URLS, API_ENDPOINTS, DEFAULT_TIMEOUT_MS, USER_AGENT } from "../references/pop-mcp/src/constants.js";
import type { InvoiceData } from "../references/pop-mcp/src/schemas/invoice.js";
import type { ApiContext } from "../references/pop-mcp/src/types.js";

type Address = NonNullable<InvoiceData["pdf"]>["head"]["billing"][number];
type Params = { data: InvoiceData; send_email?: boolean } & Record<string, unknown>;

// The page prints the fields in this order and ignores address_2.
function toPageAddress(address: Address): Record<string, string | undefined> {
  return {
    first_name: address.first_name,
    last_name: address.last_name,
    company: address.company,
    address_1: [address.address_1, address.address_2].filter(Boolean).join(", "),
    city: address.city,
    state: address.state,
    postcode: address.postcode,
    country: address.country,
    email: address.email,
    phone: address.phone,
  };
}

function customerAddress({ transferee_client: { personal_data: person, place } }: InvoiceData): Address {
  return {
    first_name: person.first_name,
    last_name: person.last_name,
    company: person.company_name,
    address_1: place.address,
    city: place.city,
    state: place.province_id,
    postcode: place.zip_code,
    country: place.country_id,
    email: person.email,
  };
}

function supplierAddress({ transfer_lender: { place } }: InvoiceData): string {
  const city = [place.zip_code, place.city, place.province_id && `(${place.province_id})`].filter(Boolean).join(" ");
  return [place.address, city, place.country_id].filter(Boolean).join(", ");
}

// The API accepts one original invoice. Sending more would lose the others.
function withOriginalInvoice(data: InvoiceData): InvoiceData {
  const originals = data.connected_invoice_data;
  if (!originals?.length) return data;
  if (originals.length > 1) {
    throw new Error("POP accepts only one original invoice in connected_invoice_data. Create one credit note for each invoice.");
  }
  return { ...data, connected_invoice_data: originals[0] } as unknown as InvoiceData;
}

// Puts the addresses where the API reads them. Without a billing address, or with
// one that has no name, the customer of the invoice is used.
function withPageAddresses(data: InvoiceData): InvoiceData {
  const customer = customerAddress(data);
  const given = data.pdf?.head?.billing?.[0];
  const named = given && (given.company || given.first_name || given.last_name);
  const billing = !given
    ? customer
    : named
      ? given
      : { ...given, first_name: customer.first_name, last_name: customer.last_name, company: customer.company };
  const shipping = data.pdf?.head?.shipping?.[0];
  const pdf = {
    ...data.pdf,
    head: { ...data.pdf?.head, store_info_address: data.pdf?.head?.store_info_address?.trim() || supplierAddress(data) },
    billing: toPageAddress(billing),
    ...(shipping ? { shipping: toPageAddress(shipping) } : {}),
  };
  return { ...data, pdf } as unknown as InvoiceData;
}

async function createPdf(params: Params, ctx: ApiContext) {
  const { data: given, send_email: sendEmail, ...extras } = params;
  const { email_invoice: email, ...page } = given.pdf ?? {};
  const data = { ...given, pdf: sendEmail && email ? { ...page, email_invoice: email } : page };
  const note = sendEmail
    ? " No email was sent, because data.pdf.email_invoice is missing."
    : email
      ? " No email was sent, because send_email is not true."
      : "";
  try {
    const response = await axios.post<ArrayBuffer>(
      `${API_BASE_URLS[ctx.environment]}${API_ENDPOINTS.createPdf}`,
      { license_key: ctx.apiKey, user_agent: "pop-mcp", user_agent_version: "1.0.0", ...extras, data },
      {
        timeout: DEFAULT_TIMEOUT_MS,
        responseType: "arraybuffer",
        headers: { "Content-Type": "application/json", "User-Agent": USER_AGENT, "X-API-Key": ctx.apiKey },
      }
    );
    const body = Buffer.from(response.data);
    if (body.subarray(0, 5).toString("latin1") !== "%PDF-") {
      // The HTML version, or the JSON answer after an email.
      return { content: [{ type: "text" as const, text: body.toString("utf8") }] };
    }
    const filename = `${data.filename.replace(/\.pdf$/i, "")}.pdf`;
    return {
      content: [
        { type: "text" as const, text: `PDF created: ${filename} (${body.length} bytes). The file is attached.${note}` },
        {
          type: "resource" as const,
          resource: {
            uri: `pop://invoices/${encodeURIComponent(filename)}`,
            mimeType: "application/pdf",
            blob: body.toString("base64"),
          },
        },
      ],
    };
  } catch (error) {
    // Error answers are binary here too: decode them, so that the message is kept.
    if (error instanceof AxiosError && error.response?.data) {
      const text = Buffer.from(error.response.data as ArrayBuffer).toString("utf8");
      try {
        error.response.data = JSON.parse(text);
      } catch {
        error.response.data = undefined;
      }
    }
    return { isError: true, content: [{ type: "text" as const, text: handleApiError(error) }] };
  }
}

// Gives pop-mcp a server that corrects its invoice tools while they are registered.
// Their names, descriptions and input schemas do not change.
export function withCorrections(server: McpServer, ctx: ApiContext): McpServer {
  const registerTool = (name: string, config: unknown, handler: (params: Params, extra: unknown) => unknown) => {
    const hasPage = name === "pop_create_pdf_invoice" || name === "pop_create_zugferd_invoice";
    const corrected = (params: Params, extra: unknown) => {
      let data: InvoiceData;
      try {
        data = withOriginalInvoice(params.data);
      } catch (error) {
        return { isError: true, content: [{ type: "text", text: `Error: ${(error as Error).message}` }] };
      }
      if (hasPage) data = withPageAddresses(data);
      return name === "pop_create_pdf_invoice" ? createPdf({ ...params, data }, ctx) : handler({ ...params, data }, extra);
    };
    return server.registerTool(name, config as never, corrected as never);
  };
  return { registerTool } as unknown as McpServer;
}
