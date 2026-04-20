// Direct fetch to the Anthropic Messages API — no SDK needed.
// Docs: https://docs.anthropic.com/en/api/messages
// Default model: Sonnet 4.6 (claude-sonnet-4-20250514 was retired from the API). Override with ANTHROPIC_MODEL.

export const EXTRACTION_PROMPT = `Sos un extractor de datos financieros. Analizá este brokerage statement y devolvé ÚNICAMENTE un JSON válido con esta estructura exacta, sin texto adicional:
{
  "client_name": "",
  "account_number": "",
  "currency": "USD|EUR|ARS",
  "period_start": "YYYY-MM-DD",
  "period_end": "YYYY-MM-DD",
  "beginning_value": 0,
  "ending_value": 0,
  "deposits": 0,
  "withdrawals": 0,
  "dividends": 0,
  "market_appreciation": 0,
  "expenses": 0,
  "realized_gain_loss": 0,
  "unrealized_gain_loss": 0,
  "holdings": [
    {
      "symbol": "",
      "description": "",
      "asset_type": "ETF|Equity|Cash|Bond|Other",
      "quantity": 0,
      "price": 0,
      "market_value": 0,
      "cost_basis": 0,
      "unrealized_gl": 0,
      "pct_of_account": 0,
      "est_yield": 0,
      "est_annual_income": 0
    }
  ],
  "transactions": [
    {
      "date": "YYYY-MM-DD",
      "category": "",
      "action": "",
      "symbol": "",
      "description": "",
      "quantity": 0,
      "price": 0,
      "amount": 0,
      "realized_gl": 0
    }
  ]
}

Reglas:
- Si un campo no aparece en el statement, usá null (no inventes datos).
- Fechas en formato ISO YYYY-MM-DD.
- Números como floats sin símbolos de moneda (ni $, USD, €, AR$, ARS, puntos de miles, etc.).
- "currency" DEBE ser uno de: "USD", "EUR", "ARS".
  * Detectalo mirando los símbolos y textos del statement:
    - "$", "US$", "USD", "U.S. Dollars" → "USD"
    - "€", "EUR", "Euros" → "EUR"
    - "AR$", "$ (Pesos)", "ARS", "Pesos Argentinos" → "ARS"
  * Si hay ambigüedad, usá el contexto del broker y del país. Si no podés decidir, devolvé "USD".
- Asset type debe ser uno de: ETF, Equity, Cash, Bond, Other.
- Devolvé ÚNICAMENTE el objeto JSON, sin markdown ni explicación.`;

export type ExtractedStatement = {
  client_name: string | null;
  account_number: string | null;
  currency: "USD" | "EUR" | "ARS" | null;
  period_start: string | null;
  period_end: string | null;
  beginning_value: number | null;
  ending_value: number | null;
  deposits: number | null;
  withdrawals: number | null;
  dividends: number | null;
  market_appreciation: number | null;
  expenses: number | null;
  realized_gain_loss: number | null;
  unrealized_gain_loss: number | null;
  holdings: Array<{
    symbol: string | null;
    description: string | null;
    asset_type: string | null;
    quantity: number | null;
    price: number | null;
    market_value: number | null;
    cost_basis: number | null;
    unrealized_gl: number | null;
    pct_of_account: number | null;
    est_yield: number | null;
    est_annual_income: number | null;
  }>;
  transactions: Array<{
    date: string | null;
    category: string | null;
    action: string | null;
    symbol: string | null;
    description: string | null;
    quantity: number | null;
    price: number | null;
    amount: number | null;
    realized_gl: number | null;
  }>;
};

type AnthropicMessage = {
  id: string;
  content: Array<{ type: string; text?: string }>;
};

export async function extractStatementFromPdf(pdfBase64: string): Promise<ExtractedStatement> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");

  const model = process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-6";

  const body = {
    model,
    max_tokens: 8192,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "document",
            source: {
              type: "base64",
              media_type: "application/pdf",
              data: pdfBase64,
            },
          },
          { type: "text", text: EXTRACTION_PROMPT },
        ],
      },
    ],
  };

  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const detail = await resp.text().catch(() => "");
    throw new Error(`Anthropic API ${resp.status}: ${detail.slice(0, 400)}`);
  }

  const msg: AnthropicMessage = await resp.json();
  const text = (msg.content ?? [])
    .filter((b) => b.type === "text" && typeof b.text === "string")
    .map((b) => b.text as string)
    .join("\n")
    .trim();

  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

  try {
    return JSON.parse(cleaned) as ExtractedStatement;
  } catch {
    throw new Error(
      `Claude returned invalid JSON. First 500 chars: ${cleaned.slice(0, 500)}`
    );
  }
}
