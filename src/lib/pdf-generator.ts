import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { IBillingLineItem } from "@/models/Quotation";

export interface PdfDocumentPayload {
  kind: "INVOICE" | "QUOTATION";
  documentNumber: string;
  title: string;
  status: string;
  issueDate: string;
  dueOrValidLabel: string;
  dueOrValidDate: string;
  business: {
    name: string;
    email: string;
    phone: string;
    address: string;
    gstNumber?: string;
  };
  customer: {
    name: string;
    email: string;
    phone?: string;
    address?: string;
    gstNumber?: string;
  };
  lineItems: IBillingLineItem[];
  subtotal: number;
  discountAmount: number;
  taxTotal: number;
  grandTotal: number;
  amountPaid?: number;
  balanceDue?: number;
  notes?: string;
  terms?: string;
}

function sanitize(text: string): string {
  return (text || "")
    .replace(/₹/g, "INR ")
    .replace(/[^\x20-\x7E\n]/g, " ")
    .trim();
}

function formatMoney(amount: number): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return `INR ${num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function wrapLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const clean = sanitize(text);
  if (!clean) return [];
  const paragraphs = clean.split("\n");
  const result: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        result.push(current);
        current = words[i];
      }
    }
    result.push(current);
  }
  return result;
}

export async function generateBillingPdf(
  payload: PdfDocumentPayload
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4 width (pt)
  const pageHeight = 841.89; // A4 height (pt)
  const margin = 44;
  const contentWidth = pageWidth - margin * 2;

  const colorText = rgb(0.09, 0.09, 0.11);
  const colorMuted = rgb(0.42, 0.44, 0.48);
  const colorAccent = rgb(0.145, 0.388, 0.922); // blue-600
  const colorBorder = rgb(0.87, 0.88, 0.9);
  const colorSurface = rgb(0.97, 0.97, 0.98);

  let page: PDFPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  function drawRightText(
    targetPage: PDFPage,
    text: string,
    rightX: number,
    yPos: number,
    font: PDFFont,
    size: number,
    color = colorText
  ) {
    const safe = sanitize(text);
    const width = font.widthOfTextAtSize(safe, size);
    targetPage.drawText(safe, {
      x: rightX - width,
      y: yPos,
      size,
      font,
      color,
    });
  }

  function ensureSpace(requiredHeight: number) {
    if (y - requiredHeight < margin + 32) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  }

  // Top Accent Bar
  page.drawRectangle({
    x: 0,
    y: pageHeight - 8,
    width: pageWidth,
    height: 8,
    color: colorAccent,
  });

  // Header Left: Business Info
  page.drawText(sanitize(payload.business.name), {
    x: margin,
    y,
    size: 18,
    font: fontBold,
    color: colorText,
  });

  // Header Right: Document Kind & Number
  drawRightText(
    page,
    payload.kind,
    pageWidth - margin,
    y,
    fontBold,
    20,
    colorAccent
  );

  y -= 18;
  const bizLines = [
    payload.business.address,
    `${payload.business.email}  |  ${payload.business.phone}`,
    payload.business.gstNumber ? `GSTIN: ${payload.business.gstNumber}` : "",
  ].filter(Boolean);

  for (const line of bizLines) {
    page.drawText(sanitize(line), {
      x: margin,
      y,
      size: 9,
      font: fontRegular,
      color: colorMuted,
    });
    y -= 13;
  }

  // Metadata Box Right
  const metaYStart = pageHeight - margin - 22;
  drawRightText(
    page,
    `No: ${payload.documentNumber}`,
    pageWidth - margin,
    metaYStart,
    fontBold,
    10.5,
    colorText
  );
  drawRightText(
    page,
    `Issued: ${payload.issueDate}`,
    pageWidth - margin,
    metaYStart - 14,
    fontRegular,
    9,
    colorMuted
  );
  drawRightText(
    page,
    `${payload.dueOrValidLabel}: ${payload.dueOrValidDate}`,
    pageWidth - margin,
    metaYStart - 27,
    fontRegular,
    9,
    colorMuted
  );
  drawRightText(
    page,
    `Status: ${payload.status.replace(/_/g, " ").toUpperCase()}`,
    pageWidth - margin,
    metaYStart - 40,
    fontBold,
    9,
    colorAccent
  );

  y = Math.min(y, metaYStart - 54);

  // Horizontal Divider
  page.drawLine({
    start: { x: margin, y },
    end: { x: pageWidth - margin, y },
    thickness: 1,
    color: colorBorder,
  });
  y -= 18;

  // Bill To & Subject Card
  page.drawRectangle({
    x: margin,
    y: y - 64,
    width: contentWidth,
    height: 70,
    color: colorSurface,
    borderColor: colorBorder,
    borderWidth: 0.75,
  });

  page.drawText("BILL TO", {
    x: margin + 12,
    y: y - 10,
    size: 8,
    font: fontBold,
    color: colorMuted,
  });
  page.drawText(sanitize(payload.customer.name), {
    x: margin + 12,
    y: y - 24,
    size: 11,
    font: fontBold,
    color: colorText,
  });
  const custMeta = [
    payload.customer.email,
    payload.customer.phone ? `| ${payload.customer.phone}` : "",
  ]
    .filter(Boolean)
    .join(" ");
  page.drawText(sanitize(custMeta), {
    x: margin + 12,
    y: y - 37,
    size: 8.5,
    font: fontRegular,
    color: colorMuted,
  });
  if (payload.customer.address) {
    page.drawText(sanitize(payload.customer.address).slice(0, 68), {
      x: margin + 12,
      y: y - 49,
      size: 8.5,
      font: fontRegular,
      color: colorMuted,
    });
  }
  if (payload.customer.gstNumber) {
    page.drawText(sanitize(`GSTIN: ${payload.customer.gstNumber}`), {
      x: margin + 12,
      y: y - 60,
      size: 8,
      font: fontBold,
      color: colorMuted,
    });
  }

  // Right side of Bill To card: Document Title / Reference
  drawRightText(
    page,
    "PROJECT / REFERENCE",
    pageWidth - margin - 12,
    y - 10,
    fontBold,
    8,
    colorMuted
  );
  const titleLines = wrapLines(payload.title, fontBold, 10, 210).slice(0, 3);
  titleLines.forEach((line, idx) => {
    drawRightText(
      page,
      line,
      pageWidth - margin - 12,
      y - 25 - idx * 13,
      fontBold,
      10,
      colorText
    );
  });

  y -= 84;

  // Table Column Coordinates
  const colDescX = margin + 8;
  const colQtyRight = margin + 295;
  const colRateRight = margin + 375;
  const colTaxRight = margin + 425;
  const colTotalRight = pageWidth - margin - 8;

  function drawTableHeader() {
    page.drawRectangle({
      x: margin,
      y: y - 22,
      width: contentWidth,
      height: 24,
      color: rgb(0.11, 0.13, 0.18),
    });

    const textY = y - 14;
    const white = rgb(1, 1, 1);
    page.drawText("ITEM DESCRIPTION", {
      x: colDescX,
      y: textY,
      size: 8.5,
      font: fontBold,
      color: white,
    });
    drawRightText(page, "QTY", colQtyRight, textY, fontBold, 8.5, white);
    drawRightText(page, "RATE", colRateRight, textY, fontBold, 8.5, white);
    drawRightText(page, "TAX", colTaxRight, textY, fontBold, 8.5, white);
    drawRightText(page, "AMOUNT", colTotalRight, textY, fontBold, 8.5, white);
    y -= 26;
  }

  drawTableHeader();

  // Table Rows
  for (let i = 0; i < payload.lineItems.length; i++) {
    const item = payload.lineItems[i];
    const descLines = wrapLines(item.description, fontRegular, 9.5, 235);
    const rowHeight = Math.max(24, descLines.length * 13 + 10);

    if (y - rowHeight < margin + 50) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
      drawTableHeader();
    }

    if (i % 2 === 1) {
      page.drawRectangle({
        x: margin,
        y: y - rowHeight + 4,
        width: contentWidth,
        height: rowHeight,
        color: colorSurface,
      });
    }

    descLines.forEach((line, lineIdx) => {
      page.drawText(line, {
        x: colDescX,
        y: y - 11 - lineIdx * 13,
        size: 9.5,
        font: lineIdx === 0 ? fontBold : fontRegular,
        color: colorText,
      });
    });

    const numY = y - 11;
    drawRightText(page, String(item.quantity), colQtyRight, numY, fontRegular, 9.5);
    drawRightText(
      page,
      formatMoney(item.unitPrice),
      colRateRight,
      numY,
      fontRegular,
      9
    );
    drawRightText(page, `${item.taxRate}%`, colTaxRight, numY, fontRegular, 9);
    drawRightText(
      page,
      formatMoney(item.lineTotal),
      colTotalRight,
      numY,
      fontBold,
      9.5
    );

    y -= rowHeight;
    page.drawLine({
      start: { x: margin, y: y + 4 },
      end: { x: pageWidth - margin, y: y + 4 },
      thickness: 0.5,
      color: colorBorder,
    });
  }

  y -= 14;
  ensureSpace(125);

  // Totals Summary Block (Right-Aligned)
  const summaryLeftX = pageWidth - margin - 230;
  const summaryRows: Array<{ label: string; value: string; bold?: boolean; accent?: boolean }> = [
    { label: "Subtotal", value: formatMoney(payload.subtotal) },
  ];

  if (payload.discountAmount > 0) {
    summaryRows.push({
      label: "Discount",
      value: `- ${formatMoney(payload.discountAmount)}`,
    });
  }

  summaryRows.push({ label: "Total Tax (GST)", value: formatMoney(payload.taxTotal) });
  summaryRows.push({
    label: "Grand Total",
    value: formatMoney(payload.grandTotal),
    bold: true,
    accent: true,
  });

  if (payload.kind === "INVOICE") {
    summaryRows.push({
      label: "Amount Paid",
      value: formatMoney(payload.amountPaid ?? 0),
    });
    summaryRows.push({
      label: "Balance Due",
      value: formatMoney(payload.balanceDue ?? payload.grandTotal),
      bold: true,
    });
  }

  for (const row of summaryRows) {
    if (row.accent) {
      page.drawRectangle({
        x: summaryLeftX - 8,
        y: y - 6,
        width: 238,
        height: 22,
        color: rgb(0.93, 0.96, 1),
      });
    }

    page.drawText(row.label, {
      x: summaryLeftX,
      y,
      size: row.bold ? 10 : 9.5,
      font: row.bold ? fontBold : fontRegular,
      color: row.accent ? colorAccent : colorText,
    });
    drawRightText(
      page,
      row.value,
      pageWidth - margin - 6,
      y,
      row.bold ? fontBold : fontRegular,
      row.bold ? 10 : 9.5,
      row.accent ? colorAccent : colorText
    );
    y -= row.accent ? 24 : 17;
  }

  // Notes & Terms
  if (payload.notes || payload.terms) {
    y -= 10;
    ensureSpace(70);

    if (payload.notes) {
      page.drawText("NOTES", {
        x: margin,
        y,
        size: 8.5,
        font: fontBold,
        color: colorMuted,
      });
      y -= 13;
      for (const line of wrapLines(payload.notes, fontRegular, 9, contentWidth)) {
        ensureSpace(16);
        page.drawText(line, { x: margin, y, size: 9, font: fontRegular, color: colorText });
        y -= 12.5;
      }
      y -= 8;
    }

    if (payload.terms) {
      ensureSpace(30);
      page.drawText("TERMS & CONDITIONS", {
        x: margin,
        y,
        size: 8.5,
        font: fontBold,
        color: colorMuted,
      });
      y -= 13;
      for (const line of wrapLines(payload.terms, fontRegular, 9, contentWidth)) {
        ensureSpace(16);
        page.drawText(line, { x: margin, y, size: 9, font: fontRegular, color: colorMuted });
        y -= 12.5;
      }
    }
  }

  // Footer on all pages
  const pages = pdfDoc.getPages();
  pages.forEach((p, idx) => {
    p.drawLine({
      start: { x: margin, y: 36 },
      end: { x: pageWidth - margin, y: 36 },
      thickness: 0.5,
      color: colorBorder,
    });
    p.drawText(
      sanitize(`Generated via ServiceHub for ${payload.business.name}`),
      { x: margin, y: 22, size: 8, font: fontRegular, color: colorMuted }
    );
    drawRightText(
      p,
      `Page ${idx + 1} of ${pages.length}`,
      pageWidth - margin,
      22,
      fontRegular,
      8,
      colorMuted
    );
  });

  return pdfDoc.save();
}
