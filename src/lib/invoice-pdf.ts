"use client";

import { jsPDF } from "jspdf";
import { SITE } from "@/lib/site";

// Sale invoice (товарный чек / накладная) generator. The font we ship in
// jsPDF doesn't include Cyrillic, so we transliterate Russian text to a
// safe Latin-extended subset for the PDF layer. The HTML / customer view
// keeps full Cyrillic; this is only for the printable doc.
const TRANSLIT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z",
  и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r",
  с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch",
  ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
  А: "A", Б: "B", В: "V", Г: "G", Д: "D", Е: "E", Ё: "YO", Ж: "ZH", З: "Z",
  И: "I", Й: "Y", К: "K", Л: "L", М: "M", Н: "N", О: "O", П: "P", Р: "R",
  С: "S", Т: "T", У: "U", Ф: "F", Х: "H", Ц: "TS", Ч: "CH", Ш: "SH", Щ: "SCH",
  Ъ: "", Ы: "Y", Ь: "", Э: "E", Ю: "YU", Я: "YA",
};

function tr(s: string): string {
  return s.replace(/[А-Яа-яЁё]/g, (c) => TRANSLIT[c] ?? c);
}

const fmtMoney = (kop: number) => `${(kop / 100).toLocaleString("ru-RU")} RUB`;

export type InvoiceData = {
  number: string;
  createdAt: Date;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  city?: string;
  address?: string;
  pickupPointAddress?: string;
  trackingNumber?: string;
  deliveryMethod: string;
  paymentMethod: string;
  items: Array<{
    productName: string;
    productSku: string;
    unitPrice: number;
    quantity: number;
    totalPrice: number;
  }>;
  subtotal: number;
  discount: number;
  deliveryCost: number;
  total: number;
};

export function generateInvoicePdf(data: InvoiceData): jsPDF {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const W = 210;
  let y = 18;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(tr(SITE.name), 14, y);
  y += 6;
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(tr(SITE.legalName), 14, y);
  y += 5;
  doc.text(`INN: ${SITE.inn}  /  OGRNIP: ${SITE.ogrnip}`, 14, y);
  y += 5;
  doc.text(tr(SITE.address), 14, y);

  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(`Tovarnyy chek ${tr(data.number)}`, W - 14, 18, { align: "right" });
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(
    data.createdAt.toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" }),
    W - 14,
    24,
    { align: "right" }
  );

  y += 12;
  doc.setDrawColor(180);
  doc.line(14, y, W - 14, y);
  y += 7;

  // Customer block
  doc.setFont("helvetica", "bold");
  doc.text("Pokupatel'", 14, y);
  doc.setFont("helvetica", "normal");
  y += 5;
  doc.text(tr(data.customerName), 14, y);
  y += 5;
  doc.text(data.customerEmail, 14, y);
  if (data.customerPhone) {
    y += 5;
    doc.text(data.customerPhone, 14, y);
  }
  y += 5;
  if (data.city) {
    doc.text(`Gorod: ${tr(data.city)}`, 14, y);
    y += 5;
  }
  if (data.pickupPointAddress) {
    doc.text(`Punkt vydachi: ${tr(data.pickupPointAddress)}`, 14, y);
    y += 5;
  } else if (data.address) {
    doc.text(`Adres: ${tr(data.address)}`, 14, y);
    y += 5;
  }
  doc.text(`Dostavka: ${tr(data.deliveryMethod)}`, 14, y);
  y += 5;
  doc.text(`Oplata: ${tr(data.paymentMethod)}`, 14, y);
  if (data.trackingNumber) {
    y += 5;
    doc.text(`Trek-nomer: ${data.trackingNumber}`, 14, y);
  }

  // Items table
  y += 8;
  doc.setFont("helvetica", "bold");
  doc.text("Pozitsii", 14, y);
  y += 4;
  doc.setDrawColor(180);
  doc.line(14, y, W - 14, y);
  y += 5;
  doc.setFontSize(9);
  doc.text("Tovar", 14, y);
  doc.text("Kol-vo", 130, y);
  doc.text("Tsena", 150, y);
  doc.text("Summa", 195, y, { align: "right" });
  y += 4;
  doc.setFont("helvetica", "normal");

  for (const item of data.items) {
    if (y > 270) {
      doc.addPage();
      y = 20;
    }
    const wrappedName = doc.splitTextToSize(`${tr(item.productName)} (${item.productSku})`, 110);
    doc.text(wrappedName, 14, y);
    const lineCount = Array.isArray(wrappedName) ? wrappedName.length : 1;
    doc.text(String(item.quantity), 130, y);
    doc.text(fmtMoney(item.unitPrice), 150, y);
    doc.text(fmtMoney(item.totalPrice), 195, y, { align: "right" });
    y += 4 * lineCount + 2;
  }

  y += 4;
  doc.setDrawColor(180);
  doc.line(14, y, W - 14, y);
  y += 5;
  doc.setFontSize(10);

  const totalRow = (label: string, value: string, bold = false) => {
    if (bold) doc.setFont("helvetica", "bold");
    else doc.setFont("helvetica", "normal");
    doc.text(label, 130, y);
    doc.text(value, 195, y, { align: "right" });
    y += 5;
  };

  totalRow("Tovary", fmtMoney(data.subtotal));
  if (data.discount > 0) totalRow("Skidka", `-${fmtMoney(data.discount)}`);
  totalRow("Dostavka", fmtMoney(data.deliveryCost));
  doc.setDrawColor(60);
  doc.line(130, y - 2, W - 14, y - 2);
  totalRow("Itogo", fmtMoney(data.total), true);

  y += 8;
  doc.setFontSize(8);
  doc.setFont("helvetica", "italic");
  doc.text(
    "Dokument sformirovan avtomaticheski. Bez podpisi i pechati. Soglasno 54-FZ chek vydaetsya v elektronnom vide.",
    14,
    y
  );

  return doc;
}

export function downloadInvoice(data: InvoiceData) {
  const pdf = generateInvoicePdf(data);
  pdf.save(`invoice-${data.number}.pdf`);
}
