import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage } from 'pdf-lib';
import { ContractFormFields } from '../types/crm';

const DARK_BROWN = rgb(0.204, 0.125, 0.078);
const ACCENT_BROWN = rgb(0.545, 0.353, 0.212);
const WARM_BG = rgb(0.953, 0.922, 0.886);
const TEXT_DARK = rgb(0.11, 0.11, 0.12);
const TEXT_MUTED = rgb(0.42, 0.42, 0.45);
const BORDER_LIGHT = rgb(0.84, 0.80, 0.75);
const WHITE = rgb(1, 1, 1);

function formatTodayDate(): string {
  return new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (font.widthOfTextAtSize(testLine, size) <= maxWidth) {
      currentLine = testLine;
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}

export async function generateContractPdfBytes(fields: ContractFormFields): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontSerifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const marginX = 54;
  const contentWidth = pageWidth - marginX * 2;
  const bottomMargin = 62;

  const effectiveDate = formatTodayDate();
  const legalName = fields.legalName.trim() || '____________________';
  const kvkNumber = fields.kvkNumber.trim() || '__________';
  const vatNumber = fields.vatNumber.trim() || '__________';
  const tradingName = fields.tradingName.trim() || 'Restaurant';
  const address = fields.address.trim() || 'Enschede, Netherlands';
  const acceptanceMins = fields.orderAcceptanceMinutes.trim() || '10';
  const deliveryZone = fields.deliveryZone.trim() || 'Enschede & surrounding area';
  const activationDate = fields.activationDate.trim() || 'To be confirmed upon onboarding';
  const sunmiSerial = fields.sunmiModelSerial.trim() || 'To be recorded at handover';
  const sunmiHandover = fields.sunmiHandoverDate.trim() || 'To be recorded at handover';
  const refundsProc = fields.refundsProcedure.trim() || 'Standard Spoonfull 14-day dispute review';
  const supportContacts = fields.customerSupportContacts.trim() || fields.restaurantEmail || 'Provided at onboarding';
  const liabilityCap = fields.liabilityCap.trim() || 'Applicable statutory law governs';
  const commission = Number.isFinite(fields.commissionRate) ? fields.commissionRate : 10;

  let pageNumber = 0;
  let page!: PDFPage;
  let y = pageHeight;

  const addNewPage = (withHeader = true): PDFPage => {
    page = pdfDoc.addPage([pageWidth, pageHeight]);
    pageNumber += 1;
    y = pageHeight - 50;

    if (withHeader && pageNumber > 1) {
      page.drawText('SPOONFULL / RESTAURANT PARTNERSHIPS', {
        x: pageWidth - marginX - fontBold.widthOfTextAtSize('SPOONFULL / RESTAURANT PARTNERSHIPS', 7.5),
        y: pageHeight - 36,
        size: 7.5,
        font: fontBold,
        color: ACCENT_BROWN,
      });
      y = pageHeight - 66;
    }

    // Footer
    page.drawLine({
      start: { x: marginX, y: 42 },
      end: { x: pageWidth - marginX, y: 42 },
      thickness: 0.5,
      color: BORDER_LIGHT,
    });
    const footerText = `SPOONFULL • PARTNERSHIP AGREEMENT  |  ${pageNumber}`;
    page.drawText(footerText, {
      x: pageWidth - marginX - fontRegular.widthOfTextAtSize(footerText, 8),
      y: 28,
      size: 8,
      font: fontRegular,
      color: TEXT_MUTED,
    });

    return page;
  };

  const ensureSpace = (neededHeight: number) => {
    if (y - neededHeight < bottomMargin) {
      addNewPage(true);
    }
  };

  const drawParagraph = (text: string, size = 9.5, lineHeight = 13.5, isBold = false, color = TEXT_DARK) => {
    const font = isBold ? fontBold : fontRegular;
    const lines = wrapText(text, font, size, contentWidth);
    for (const line of lines) {
      ensureSpace(lineHeight + 2);
      page.drawText(line, { x: marginX, y, size, font, color });
      y -= lineHeight;
    }
    y -= 5;
  };

  const drawHeading = (title: string, size = 11.5) => {
    ensureSpace(26);
    y -= 4;
    page.drawText(title, {
      x: marginX,
      y,
      size,
      font: fontSerifBold,
      color: ACCENT_BROWN,
    });
    y -= 16;
  };

  const drawBannerHeading = (title: string) => {
    ensureSpace(26);
    y -= 2;
    page.drawRectangle({
      x: marginX,
      y: y - 4,
      width: contentWidth,
      height: 18,
      color: WARM_BG,
    });
    page.drawText(title, {
      x: marginX + 6,
      y: y + 1,
      size: 9.5,
      font: fontBold,
      color: DARK_BROWN,
    });
    y -= 22;
  };

  // --- PAGE 1 HEADER ---
  addNewPage(false);
  page.drawText('SPOONFULL / RESTAURANT PARTNERSHIPS', {
    x: pageWidth - marginX - fontBold.widthOfTextAtSize('SPOONFULL / RESTAURANT PARTNERSHIPS', 7.5),
    y: pageHeight - 36,
    size: 7.5,
    font: fontBold,
    color: ACCENT_BROWN,
  });

  // Dark Brown Title Box
  page.drawRectangle({
    x: marginX,
    y: pageHeight - 102,
    width: contentWidth,
    height: 44,
    color: DARK_BROWN,
  });
  page.drawText('Spoonfull', {
    x: marginX + 12,
    y: pageHeight - 91,
    size: 26,
    font: fontSerifBold,
    color: WHITE,
  });

  y = pageHeight - 124;
  page.drawText('Restaurant Partnership Agreement', {
    x: marginX,
    y,
    size: 17,
    font: fontSerifBold,
    color: DARK_BROWN,
  });
  y -= 10;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 1.5,
    color: ACCENT_BROWN,
  });
  y -= 16;
  page.drawText(`NETHERLANDS  •  ${effectiveDate.toUpperCase()}`, {
    x: marginX,
    y,
    size: 8.5,
    font: fontBold,
    color: TEXT_MUTED,
  });
  y -= 22;

  // Parties & Effective Date
  drawHeading('Parties and effective date');
  drawParagraph(
    `This Restaurant Partnership Agreement ("Agreement") is entered into on ${effectiveDate} between (1) Spoonfull, a registered trade name of Raj Curry House B.V., a Dutch private limited company with its statutory seat in Enschede, registered with the Dutch Chamber of Commerce (KvK) under number 95201769, with its principal business address at Deurningerstraat 91 B, 7514 BE Enschede, Netherlands ("Spoonfull"); and (2) the operator of ${tradingName} (legal name: ${legalName}), registered with KvK number ${kvkNumber}, VAT number ${vatNumber}, with its business address at ${address} ("Restaurant"). Each is a "Party" and together the "Parties". The Agreement takes effect on ${effectiveDate}.`
  );

  // Clauses 1 - 15
  drawHeading('1. Purpose and independent status');
  drawParagraph(
    'Spoonfull operates a digital marketplace through which customers may order food from participating restaurants ("Platform"). Spoonfull grants Restaurant a non-exclusive, revocable right to list its approved menu and receive orders subject to this Agreement. Restaurant remains an independent business and the seller of its food to customers; no employment, agency, franchise, exclusivity or partnership in the legal sense is created. Spoonfull acts solely as a digital marketplace and does not provide, arrange or undertake delivery services. Spoonfull does not guarantee order volume, turnover or ranking.'
  );

  drawHeading('2. Onboarding and restaurant information');
  drawParagraph(
    'Restaurant shall provide accurate legal, contact, bank-account, menu, allergen, opening-hours, VAT, licensing and delivery information; keep it current; and provide reasonable verification documents. Restaurant warrants that it holds all necessary permits and registrations, complies with applicable food safety and hygiene rules (including HACCP-based procedures), and has adequate business and product-liability insurance. Spoonfull may refuse or suspend onboarding where information is incomplete or compliance concerns arise.'
  );

  drawHeading('3. Menu, prices and availability');
  drawParagraph(
    'Restaurant sets its own menu prices, subject to applicable law, and is responsible for descriptions, ingredients, allergen disclosures, VAT treatment, stock, preparation times and product quality. Restaurant shall promptly update availability and notify customers of substitutions; no substitution affecting allergens may be made without customer approval. Restaurant shall not misrepresent discounts, fees or delivery times. Any agreed promotional participation and funding must be documented in Schedule A.'
  );

  drawHeading('4. Order acceptance and fulfilment');
  drawParagraph(
    `Restaurant shall monitor incoming orders during its listed operating hours and accept or reject them promptly within ${acceptanceMins} minutes. Upon acceptance, Restaurant shall prepare the order safely and accurately, package it appropriately, and make it available at the agreed time. Restaurant shall notify Spoonfull promptly of delays, shortages, closures, errors, food safety incidents and customer complaints. All delivery services are provided exclusively by Restaurant, using its own personnel or third-party couriers engaged by Restaurant. Restaurant is responsible for dispatch, transport, timely and safe handover, delivery costs, driver conduct, insurance and compliance with applicable law. Restaurant remains responsible for its couriers' acts and omissions in fulfilling orders. Spoonfull does not provide or arrange delivery. Customer collection may be offered by Restaurant.`
  );

  drawHeading('5. Fees, commission and settlement');
  drawParagraph(
    `Spoonfull charges a commission of ${commission}% of the food-and-beverage subtotal of each completed order, excluding VAT and tips. Restaurant registration and onboarding are free (€0), and no monthly subscription is charged. Spoonfull shall provide a weekly settlement statement detailing completed orders, commission, refunds, adjustments and net payout. Spoonfull shall remit the net amount due to the Restaurant's verified bank account weekly, subject to bank processing times and lawful payment-provider requirements. Any additional processing, promotion or equipment fees require the Restaurant's prior written agreement. Refunds and chargebacks may be deducted only where attributable to the Restaurant under this Agreement and adequately itemised.`
  );

  drawHeading('5A. SUNMI terminal trial, instalments and ownership', 10.5);
  drawParagraph(
    'Spoonfull shall provide Restaurant with one SUNMI point-of-sale terminal (model and serial number recorded in Schedule A) on a free trial for two calendar months starting on the documented handover date ("Trial Period"). No terminal rental or purchase instalments are due during the Trial Period. The terminal remains Spoonfull\'s property throughout the Trial Period.'
  );
  drawParagraph(
    'Before the Trial Period ends, Restaurant shall notify Spoonfull in writing whether it wishes to keep the terminal. If Restaurant does not elect to keep it, or this Agreement ends during the Trial Period, Restaurant shall return the terminal, charger and accessories in reasonable condition (fair wear and tear excepted) within seven days after the Trial Period or termination.'
  );
  drawParagraph(
    'If Restaurant elects to keep the terminal, the agreed purchase price is €250 including 21% Dutch VAT (€206.61 taxable + €43.39 VAT). Spoonfull may deduct €50 from the Restaurant\'s weekly net sales proceeds for five consecutive weekly settlements after the Trial Period. Ownership transfers to Restaurant only after the full €250 purchase price has been paid.'
  );

  drawBannerHeading('5B. Special joining promotion — €2,000 commission credit');
  drawParagraph(
    `For the Restaurant under this Agreement, Spoonfull grants a one-time promotional credit of up to a maximum of €2,000 against Spoonfull commission otherwise payable under Clause 5. The credit applies only to eligible completed orders placed through the Platform from the Restaurant's first live operating date on Spoonfull (the "Activation Date"). The promotional period ends automatically at the earlier of: (a) the time when €2,000 of commission has been offset; or (b) the end of two calendar months after the Activation Date. During this period Spoonfull deducts the available credit from its ${commission}% commission before calculating the weekly net settlement. Unused credit expires automatically and has no cash value.`
  );

  drawBannerHeading('5C. Invoicing, accounting and tax responsibility');
  drawParagraph(
    'Spoonfull shall provide Restaurant with weekly settlement statements and applicable invoices or credit notes for its own commission and other agreed charges, including VAT where legally applicable. Restaurant is solely responsible for accounting for its own gross sales, determining correct VAT rates, maintaining records, filing returns and paying all VAT, income or corporate taxes arising from its business. Nothing in this clause removes Spoonfull\'s own tax, invoicing, reporting (including DAC7 where applicable) or other mandatory statutory obligations.'
  );

  drawHeading('6. Cancellations, refunds and disputes');
  drawParagraph(
    'Restaurant bears costs attributable to its own errors, missing or unsafe items, incorrect descriptions, unacceptable delays or failure to fulfil accepted orders, as well as delivery failures attributable to Restaurant or its couriers. Spoonfull bears costs attributable to its own technical or operational errors. Spoonfull may issue a customer refund or credit in line with a published and fair policy, and shall give Restaurant the reason and opportunity to contest chargebacks or deductions within 14 days.'
  );

  drawHeading('7. Customer service, brochures & no customer delivery fees');
  drawParagraph(
    'Restaurant is responsible for statutory pre-contract food and allergen information and handling food/delivery complaints. Spoonfull will provide Spoonfull-branded promotional brochures free of charge, which Restaurant agrees to make reasonably available at its premises and include with orders where appropriate. Spoonfull operates a no-delivery-fee and no-administration-fee model for customers ordering through the Platform (Clause 7B): neither Restaurant nor its couriers shall charge customers a delivery, administration, service, handling, or packaging surcharge on Spoonfull orders.'
  );
  drawParagraph(
    'Restaurant is the seller and food business operator solely responsible for food sourcing, storage, hygiene, allergens, packaging, temperature control, transport and safety (Clause 7C).'
  );

  drawHeading('8. Data protection and security');
  drawParagraph(
    'Each Party shall comply with the GDPR and Dutch implementing law. Each Party acts as an independent controller for personal data it processes for its own purposes. Customer data received through the Platform may be used by Restaurant only to fulfil orders, provide lawful customer service, and meet legal obligations.'
  );

  drawHeading('9. Intellectual property and platform use');
  drawParagraph(
    'Spoonfull retains ownership of its name, trademarks, software, interfaces and Platform content. Restaurant grants Spoonfull a non-exclusive, royalty-free licence during the term to display Restaurant\'s name, logo, menus and images solely to operate and promote its Platform listings.'
  );

  drawHeading('10. Ranking, access and fair treatment');
  drawParagraph(
    'Spoonfull shall make available to Restaurant clear information on the main parameters determining listing ranking and any paid placement, as required by applicable platform-to-business rules (EU Regulation 2019/1150).'
  );

  drawHeading('11. Term, suspension and termination');
  drawParagraph(
    'This Agreement begins on the effective date and continues indefinitely. Either Party may terminate on 30 days\' written notice, except where mandatory law requires a longer notice period. Spoonfull may suspend or terminate earlier where legally permitted for fraud, serious food-safety risk, unlawful conduct or material breach.'
  );

  drawHeading('12. Liability and indemnities');
  drawParagraph(
    'Each Party is responsible for losses directly caused by its breach, negligence or unlawful conduct. Restaurant indemnifies Spoonfull against third-party claims arising from Restaurant\'s food, allergens, unsafe preparation, inaccurate menu information, delivery operations, or tax non-compliance attributable to Restaurant or its couriers. Neither Party excludes liability where prohibited by law (including intent or deliberate recklessness).'
  );

  drawHeading('13. Changes and notices');
  drawParagraph(
    'Changes to commission or other material commercial terms require written agreement unless a lawful unilateral variation mechanism is expressly agreed. Notices shall be sent to the contact emails listed in Schedule A.'
  );

  drawHeading('14. Governing law and disputes');
  drawParagraph(
    'Dutch law governs this Agreement, without prejudice to mandatory EU or Dutch law. The Parties shall first attempt good-faith resolution within 30 days. Subject to mandatory jurisdiction rules, disputes shall be submitted to the competent court in the Netherlands in the district of Overijssel.'
  );

  drawHeading('15. Entire agreement and signatures');
  drawParagraph(
    'This Agreement and its signed schedules constitute the complete agreement. Amendments must be in writing unless applicable law permits another method.'
  );

  // --- SCHEDULE A ---
  drawHeading('Schedule A — Commercial terms', 12);
  const scheduleRows: [string, string][] = [
    ['Activation Date (first live day on Spoonfull)', activationDate],
    ['Restaurant trading name', tradingName],
    ['Registered legal entity & KvK / VAT', `${legalName} (KvK: ${kvkNumber}, VAT: ${vatNumber})`],
    ['Restaurant location(s)', address],
    ['Commission', `${commission}% of completed food-and-beverage order subtotal, excl. VAT & tips`],
    ['Onboarding / monthly subscription', '€0 (free onboarding, €0 monthly subscription)'],
    ['Settlement & invoicing', 'Weekly statement and weekly net bank payout'],
    ['Refunds / chargebacks procedure', refundsProc],
    ['Delivery model & zone', `${fields.deliveryModel || 'Restaurant-managed delivery / pickup'} — Zone: ${deliveryZone}`],
    ['Customer delivery / admin fees', '€0 (Clause 7B)'],
    ['Order acceptance deadline', `${acceptanceMins} minutes`],
    ['Special joining promotion', 'Up to €2,000 commission credit (Clause 5B)'],
    ['Equipment / POS (SUNMI)', `2-month free trial; €250 incl. VAT if retained | Model/SN: ${sunmiSerial} | Handover: ${sunmiHandover}`],
    ['Customer support contacts', supportContacts],
    ['Notices emails', `Spoonfull: info@spoonfull.nl | Restaurant: ${fields.restaurantEmail || 'Provided at onboarding'}`],
    ['Liability cap (if agreed)', liabilityCap],
  ];

  for (let i = 0; i < scheduleRows.length; i++) {
    const [label, value] = scheduleRows[i];
    const lineText = `${label}: ${value}`;
    const lines = wrapText(lineText, fontRegular, 9, contentWidth - 12);
    const boxH = lines.length * 12 + 8;
    ensureSpace(boxH + 4);

    if (i % 2 === 0) {
      page.drawRectangle({
        x: marginX,
        y: y - boxH + 10,
        width: contentWidth,
        height: boxH,
        color: WARM_BG,
      });
    }
    let rowY = y;
    for (let l = 0; l < lines.length; l++) {
      page.drawText(lines[l], {
        x: marginX + 6,
        y: rowY,
        size: 9,
        font: l === 0 ? fontBold : fontRegular,
        color: TEXT_DARK,
      });
      rowY -= 12;
    }
    y -= boxH + 2;
  }

  y -= 8;
  drawHeading('Schedule B — Operational standards', 11.5);
  drawParagraph(
    'Restaurant will: (a) maintain accurate menu, hours and allergen details; (b) prepare and package orders hygienically; (c) follow temperature and traceability requirements; (d) avoid accepting unavailable items; (e) manage its own delivery operations, maintain safe transport conditions and promptly report delivery/collection delays; (f) handle customer data only as permitted; and (g) cooperate with reasonable complaint and recall procedures.'
  );

  // --- SIGNATURES PAGE ---
  addNewPage(true);
  drawHeading('Signatures', 14);
  y -= 4;

  // Spoonfull Block
  page.drawRectangle({
    x: marginX,
    y: y - 4,
    width: contentWidth,
    height: 18,
    color: WARM_BG,
  });
  page.drawText('For Spoonfull: Raj Curry House B.V., trading as Spoonfull', {
    x: marginX + 6,
    y: y + 1,
    size: 10,
    font: fontBold,
    color: DARK_BROWN,
  });
  y -= 24;
  page.drawText('Oleksandr Filippov — Head of Technology', {
    x: marginX,
    y,
    size: 10,
    font: fontBold,
    color: TEXT_DARK,
  });
  y -= 36;
  page.drawText('Signature: ________________________', {
    x: marginX,
    y,
    size: 10,
    font: fontRegular,
    color: TEXT_DARK,
  });
  // Invisible DocuSign anchor for Spoonfull signature
  page.drawText('/sig_spoonfull/', {
    x: marginX + 65,
    y: y + 4,
    size: 2,
    font: fontRegular,
    color: WHITE,
  });

  page.drawText('Date: ________________________', {
    x: marginX + 260,
    y,
    size: 10,
    font: fontRegular,
    color: TEXT_DARK,
  });
  page.drawText('/date_spoonfull/', {
    x: marginX + 300,
    y: y + 4,
    size: 2,
    font: fontRegular,
    color: WHITE,
  });

  y -= 24;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 0.75,
    color: BORDER_LIGHT,
  });
  y -= 28;

  // Restaurant Block
  page.drawRectangle({
    x: marginX,
    y: y - 4,
    width: contentWidth,
    height: 18,
    color: WARM_BG,
  });
  page.drawText(`For Restaurant: ${tradingName} (legal entity: ${legalName})`, {
    x: marginX + 6,
    y: y + 1,
    size: 10,
    font: fontBold,
    color: DARK_BROWN,
  });
  y -= 24;
  page.drawText(`Name / title: ${fields.contactPerson || '________________'} (${fields.contactRole || 'Authorized Signatory'})`, {
    x: marginX,
    y,
    size: 10,
    font: fontBold,
    color: TEXT_DARK,
  });
  y -= 36;
  page.drawText('Signature: ________________________', {
    x: marginX,
    y,
    size: 10,
    font: fontRegular,
    color: TEXT_DARK,
  });
  // Invisible DocuSign anchor for Restaurant signature
  page.drawText('/sig_restaurant/', {
    x: marginX + 65,
    y: y + 4,
    size: 2,
    font: fontRegular,
    color: WHITE,
  });

  page.drawText('Date: ________________________', {
    x: marginX + 260,
    y,
    size: 10,
    font: fontRegular,
    color: TEXT_DARK,
  });
  page.drawText('/date_restaurant/', {
    x: marginX + 300,
    y: y + 4,
    size: 2,
    font: fontRegular,
    color: WHITE,
  });

  return pdfDoc.save();
}

export async function generateContractPdfBase64(fields: ContractFormFields): Promise<string> {
  const bytes = await generateContractPdfBytes(fields);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}
