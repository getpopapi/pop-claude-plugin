// Corrections for the tools of pop-mcp. They belong in pop-mcp: remove each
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
// - SdI status: the API answers with the notifications in data["hydra:member"].
//   pop-mcp looks for them in "notifications", so it always said that there were
//   none, also for a delivered or rejected invoice.
// - Two descriptions promised something that does not work: invoices to the Public
//   Administration, and SdI status names that the API does not use.
import axios, { AxiosError } from "axios";
import type { McpServer } from "@modelcontextprotocol/server";
import { handleApiError } from "../references/pop-mcp/src/client.js";
import { API_BASE_URLS, API_ENDPOINTS, DEFAULT_TIMEOUT_MS, USER_AGENT } from "../references/pop-mcp/src/constants.js";
import type { InvoiceData } from "../references/pop-mcp/src/schemas/invoice.js";
import type { ApiContext } from "../references/pop-mcp/src/types.js";

type Address = NonNullable<InvoiceData["pdf"]>["head"]["billing"][number];
type ToolConfig = { description: string } & Record<string, unknown>;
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

// Fails at startup when pop-mcp changes the text, so that the correction is reviewed.
function replaceText(text: string, from: string, to: string): string {
  if (!text.includes(from)) throw new Error(`Text to correct not found: ${from}`);
  return text.replace(from, () => to);
}

// Gives pop-mcp a server that corrects its invoice tools while they are registered.
// Their names and input schemas do not change.
export function withCorrections(server: McpServer, ctx: ApiContext): McpServer {
  const registerTool = (name: string, given: ToolConfig, handler: (params: Params, extra: unknown) => unknown) => {
    const config =
      name === "pop_create_sdi_invoice"
        ? {
            ...given,
            description: replaceText(
              replaceText(given.description, "private, company, freelance, pa (Public Administration)", "private, company, freelance"),
              "- For PA customers: use version='FPA12' and the 6-char PA office code as sdi_type",
              "- Invoices to the Public Administration (version 'FPA12') are not supported yet"
            ),
          }
        : given;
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

const SDI_NOTIFICATIONS: Record<string, string> = {
  RC: "delivered to the customer",
  MC: "accepted by SdI, but not delivered to the customer",
  NS: "REJECTED by SdI",
  NE: "answer of the customer",
  DT: "no answer from the customer within the time limit",
  AT: "accepted by SdI, but delivery was not possible",
};

type SdiNotification = { type: string; created_at?: string; message?: Record<string, unknown> | null };
type ToolResult = { isError?: boolean; content: unknown[]; structuredContent?: { data?: Record<string, unknown> } };

function formatSdiNotifications(uuid: string, notifications: SdiNotification[]): string {
  const lines = [`# SdI notifications for invoice ${uuid}`];
  for (const { type, created_at: date, message } of notifications) {
    lines.push("", `## ${type}: ${SDI_NOTIFICATIONS[type] ?? "see the details"}`);
    if (date) lines.push(`- Date: ${date}`);
    // Without the JSON-LD fields and the empty ones.
    const details = Object.entries(message ?? {}).filter(([key, value]) => !key.startsWith("@") && value !== null);
    for (const [key, value] of details) {
      lines.push(`- ${key}: ${typeof value === "string" ? value : JSON.stringify(value)}`);
    }
  }
  return lines.join("\n");
}

// The same for the status tools: only the SdI status is corrected.
export function withStatusCorrections(server: McpServer): McpServer {
  type StatusParams = { uuid: string; response_format?: string };
  const registerTool = (
    name: string,
    config: ToolConfig,
    handler: (params: StatusParams, extra: unknown) => Promise<ToolResult>
  ) => {
    if (name !== "pop_get_invoice_status") return server.registerTool(name, config as never, handler as never);
    const description = replaceText(
      config.description,
      `  - pending: Invoice received, awaiting processing
  - accepted: Invoice accepted and delivered to recipient
  - rejected: Invoice rejected (check details for reason and correction steps)
  - delivery: Delivery notification received`,
      Object.entries(SDI_NOTIFICATIONS)
        .map(([code, meaning]) => `  - ${code}: ${meaning}`)
        .join("\n")
    );
    const corrected = async (params: StatusParams, extra: unknown) => {
      const result = await handler(params, extra);
      const found = result.structuredContent?.data?.["hydra:member"] as SdiNotification[] | undefined;
      if (result.isError || params.response_format === "json" || !found?.length) return result;
      return { ...result, content: [{ type: "text", text: formatSdiNotifications(params.uuid, found) }] };
    };
    return server.registerTool(name, { ...config, description } as never, corrected as never);
  };
  return { registerTool } as unknown as McpServer;
}
