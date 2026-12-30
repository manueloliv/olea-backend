import { Injectable, Logger } from '@nestjs/common';
import { join } from 'path';
import sharp from 'sharp';
import { Recipe } from '../recipes/entities/recipe.entity';

// pdfmake (server-side) no trae tipos oficiales alineados con esta API;
// se usa require + tipado laxo a propósito.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const PdfPrinter = require('pdfmake/src/printer');

// TWO levels up: dist/modules/pdf/ → dist/ → dist/assets/fonts/
const FONTS_DIR = join(__dirname, '..', '..', 'assets', 'fonts');

const fonts = {
  Lora: {
    normal: join(FONTS_DIR, 'Lora-Regular.ttf'),
    bold: join(FONTS_DIR, 'Lora-Bold.ttf'),
    italics: join(FONTS_DIR, 'Lora-Italic.ttf'),
    bolditalics: join(FONTS_DIR, 'Lora-BoldItalic.ttf'),
  },
  Poppins: {
    normal: join(FONTS_DIR, 'Poppins-Regular.ttf'),
    bold: join(FONTS_DIR, 'Poppins-Bold.ttf'),
    italics: join(FONTS_DIR, 'Poppins-Italic.ttf'),
    bolditalics: join(FONTS_DIR, 'Poppins-BoldItalic.ttf'),
  },
};

// Paleta OLEA
const COLORS = {
  terracota: '#C17C53',
  salvia: '#939274',
  oliva: '#5D5A35',
  olivaDark: '#2E2C1E',
  rose: '#DAAC95',
  bege: '#D8BCA2',
  cream: '#FBF4E9',
  textMuted: '#7A755F',
  footer: '#9A927C',
};

// ***negrita cursiva***, **negrita**, ~~tachado~~ y *cursiva*, como los escribe la app.
const FORMAT =
  /\*\*\*(?!\s)(.+?)(?<!\s)\*\*\*|\*\*(?!\s)(.+?)(?<!\s)\*\*|~~(?!\s)(.+?)(?<!\s)~~|(?<!\*)\*(?![\s*])(.+?)(?:(?<![\s*])|(?<=[^\s*]\*\*))\*(?!\*)/s;

@Injectable()
export class PdfService {
  private readonly logger = new Logger(PdfService.name);
  private readonly printer = new PdfPrinter(fonts);

  async generateRecipePdf(recipe: Recipe): Promise<Buffer> {
    const cover = await this.coverImage(recipe);
    const docDefinition = this.buildDocDefinition(recipe, cover);
    const pdfDoc = this.printer.createPdfKitDocument(docDefinition);

    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      pdfDoc.on('data', (chunk: Buffer) => chunks.push(chunk));
      pdfDoc.on('end', () => resolve(Buffer.concat(chunks)));
      pdfDoc.on('error', reject);
      pdfDoc.end();
    });
  }

  /**
   * pdfmake solo admite JPG y PNG: todo se convierte a JPG (WEBP incluido),
   * respetando la orientación de la cámara. Si la imagen no se puede leer,
   * el PDF sale sin portada en vez de fallar.
   */
  private async coverImage(recipe: Recipe): Promise<string | null> {
    const base64 = recipe.photos?.[0]?.base64Data;
    if (!base64) return null;
    try {
      const jpg = await sharp(Buffer.from(base64, 'base64'))
        .rotate()
        .resize({ width: 1240, height: 600, fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: 85 })
        .toBuffer();
      return `data:image/jpeg;base64,${jpg.toString('base64')}`;
    } catch (error) {
      this.logger.warn(`No se pudo usar la portada de la receta ${recipe.id}: ${(error as Error).message}`);
      return null;
    }
  }

  private buildDocDefinition(recipe: Recipe, cover: string | null) {
    const CONTENT_WIDTH = 495;

    const ingredientsList = (recipe.ingredients ?? [])
      .sort((a, b) => a.order - b.order)
      .map((ri, idx) => {
        const name = this.stripHtml(ri.ingredient?.name ?? ri.freeTextName ?? '');
        // Por nombre: las tipografías no tienen emojis y saldrían en blanco.
        const allergens = ri.allergens?.length
          ? `(${ri.allergens.map((a) => a.name).join(', ')})`
          : '';
        const isLast = idx === (recipe.ingredients ?? []).length - 1;
        return {
          columns: [
            {
              width: 16,
              stack: [
                {
                  canvas: [
                    {
                      type: 'ellipse',
                      x: 4,
                      y: 5,
                      r1: 4,
                      r2: 4,
                      color: COLORS.salvia,
                    },
                  ],
                  width: 16,
                  height: 16,
                },
              ],
              margin: [0, 2, 0, 0] as [number, number, number, number],
            },
            {
              width: '*',
              stack: [
                {
                  text: [
                    {
                      text: `${ri.quantity} ${ri.measure?.abbreviation ?? ''}`,
                      bold: true,
                      color: COLORS.olivaDark,
                      fontSize: 11,
                    },
                    { text: `  ${name}`, color: COLORS.olivaDark, fontSize: 11 },
                    ...(allergens ? [{ text: `  ${allergens}`, fontSize: 10 }] : []),
                  ],
                  font: 'Poppins',
                },
              ],
            },
          ],
          columnGap: 8,
          margin: [0, 0, 0, isLast ? 0 : 6] as [number, number, number, number],
        };
      });

    const stepsList = (recipe.steps ?? [])
      .sort((a, b) => a.order - b.order)
      .map((step, idx) => {
        const timerNode =
          step.timerSeconds && step.timerSeconds > 0
            ? {
                table: {
                  widths: ['auto'],
                  body: [
                    [
                      {
                        text: `Temporizador: ${this.formatDuration(step.timerSeconds)}`,
                        fontSize: 9,
                        color: COLORS.terracota,
                        bold: true,
                        font: 'Poppins',
                        margin: [6, 3, 6, 3] as [number, number, number, number],
                      },
                    ],
                  ],
                },
                layout: {
                  hLineWidth: () => 0,
                  vLineWidth: () => 0,
                  fillColor: () => '#F5EDE3',
                },
                margin: [0, 4, 0, 0] as [number, number, number, number],
                width: 'auto',
              }
            : null;

        return {
          columns: [
            {
              width: 26,
              stack: [
                {
                  canvas: [
                    {
                      type: 'ellipse',
                      x: 13,
                      y: 13,
                      r1: 13,
                      r2: 13,
                      color: COLORS.terracota,
                    },
                  ],
                  width: 26,
                  height: 26,
                },
                {
                  text: String(idx + 1),
                  color: 'white',
                  alignment: 'center',
                  bold: true,
                  fontSize: 10,
                  font: 'Poppins',
                  margin: [0, -21, 0, 0] as [number, number, number, number],
                },
              ],
            },
            {
              width: '*',
              stack: [
                {
                  text: this.richText(this.stripHtml(step.content)),
                  fontSize: 11,
                  color: COLORS.olivaDark,
                  font: 'Poppins',
                  lineHeight: 1.4,
                },
                ...(timerNode ? [timerNode] : []),
              ],
            },
          ],
          columnGap: 12,
          margin: [0, 4, 0, 8] as [number, number, number, number],
        };
      });

    const contentItems: any[] = [];

    // ── HEADER: OLEA BRAND ──────────────────────────────────
    contentItems.push(
      {
        columns: [
          {
            width: '*',
            text: 'OLEA',
            font: 'Lora',
            bold: true,
            fontSize: 22,
            color: COLORS.oliva,
          },
          {
            width: '*',
            text: 'recetas que sazonan recuerdos',
            font: 'Lora',
            italics: true,
            fontSize: 10,
            color: COLORS.terracota,
            alignment: 'right',
          },
        ],
        margin: [0, 0, 0, 4] as [number, number, number, number],
      },
      {
        canvas: [
          {
            type: 'line',
            x1: 0,
            y1: 0,
            x2: CONTENT_WIDTH,
            y2: 0,
            lineWidth: 1.5,
            lineColor: COLORS.oliva,
          },
          {
            type: 'line',
            x1: 0,
            y1: 4,
            x2: CONTENT_WIDTH,
            y2: 4,
            lineWidth: 0.5,
            lineColor: COLORS.bege,
          },
        ],
        margin: [0, 0, 0, 14] as [number, number, number, number],
      },
    );

    // ── RECIPE PHOTO ────────────────────────────────────────
    if (cover) {
      contentItems.push({
        image: cover,
        fit: [CONTENT_WIDTH, 180],
        margin: [0, 0, 0, 14] as [number, number, number, number],
      });
    }

    // ── CATEGORY BADGE ──────────────────────────────────────
    if (recipe.category?.name) {
      contentItems.push({
        table: {
          widths: ['auto'],
          body: [
            [
              {
                text: recipe.category.name.toUpperCase(),
                color: 'white',
                bold: true,
                fontSize: 8,
                font: 'Poppins',
                characterSpacing: 1.5,
                fillColor: COLORS.salvia,
                margin: [12, 4, 12, 4] as [number, number, number, number],
              },
            ],
          ],
        },
        layout: 'noBorders',
        margin: [0, 0, 0, 8] as [number, number, number, number],
        keepWithNext: true,
      });
    }

    // ── RECIPE NAME ─────────────────────────────────────────
    contentItems.push({
      text: this.stripHtml(recipe.name),
      font: 'Lora',
      bold: true,
      fontSize: 28,
      color: COLORS.oliva,
      margin: [0, 0, 0, 4] as [number, number, number, number],
      keepWithNext: true,
    });

    // ── DESCRIPTION ─────────────────────────────────────────
    if (recipe.description) {
      contentItems.push({
        text: this.stripHtml(recipe.description),
        font: 'Lora',
        italics: true,
        fontSize: 11,
        color: COLORS.textMuted,
        margin: [0, 0, 0, 8] as [number, number, number, number],
        keepWithNext: true,
      });
    }

    // ── METADATA LINE ───────────────────────────────────────
    const metaParts: any[] = [];
    if (recipe.prepTimeMinutes) {
      metaParts.push({ text: `Prep ${recipe.prepTimeMinutes} min` });
    }
    if (recipe.cookTimeMinutes) {
      if (metaParts.length) metaParts.push({ text: '   ·   ', color: COLORS.bege });
      metaParts.push({ text: `Cocción ${recipe.cookTimeMinutes} min` });
    }
    if (metaParts.length) metaParts.push({ text: '   ·   ', color: COLORS.bege });
    metaParts.push({ text: `${recipe.servings} porciones` });

    contentItems.push({
      text: metaParts,
      fontSize: 10,
      color: COLORS.textMuted,
      font: 'Poppins',
      margin: [0, 0, 0, 18] as [number, number, number, number],
      keepWithNext: true,
    });

    // ── DECORATIVE DIVIDER ──────────────────────────────────
    contentItems.push({
      canvas: [
        {
          type: 'line',
          x1: 0,
          y1: 0,
          x2: (CONTENT_WIDTH - 20) / 2,
          y2: 0,
          lineWidth: 0.5,
          lineColor: COLORS.bege,
        },
        {
          type: 'ellipse',
          x: CONTENT_WIDTH / 2 - 2,
          y: -2,
          r1: 2.5,
          r2: 2.5,
          color: COLORS.rose,
        },
        {
          type: 'line',
          x1: (CONTENT_WIDTH + 20) / 2,
          y1: 0,
          x2: CONTENT_WIDTH,
          y2: 0,
          lineWidth: 0.5,
          lineColor: COLORS.bege,
        },
      ],
      margin: [0, 0, 0, 20] as [number, number, number, number],
      keepWithNext: true,
    });

    // ── INGREDIENTES (full width) ───────────────────────────
    contentItems.push(
      {
        text: 'Ingredientes',
        font: 'Lora',
        bold: true,
        fontSize: 17,
        color: COLORS.oliva,
        margin: [0, 0, 0, 10] as [number, number, number, number],
        keepWithNext: true,
      },
      ...ingredientsList,
    );

    // ── DIVIDER BETWEEN SECTIONS ────────────────────────────
    contentItems.push({
      canvas: [
        {
          type: 'line',
          x1: 0,
          y1: 0,
          x2: (CONTENT_WIDTH - 20) / 2,
          y2: 0,
          lineWidth: 0.5,
          lineColor: COLORS.bege,
        },
        {
          type: 'ellipse',
          x: CONTENT_WIDTH / 2 - 2,
          y: -2,
          r1: 2.5,
          r2: 2.5,
          color: COLORS.rose,
        },
        {
          type: 'line',
          x1: (CONTENT_WIDTH + 20) / 2,
          y1: 0,
          x2: CONTENT_WIDTH,
          y2: 0,
          lineWidth: 0.5,
          lineColor: COLORS.bege,
        },
      ],
      margin: [0, 16, 0, 18] as [number, number, number, number],
      keepWithNext: true,
    });

    // ── PREPARACIÓN (full width) ────────────────────────────
    contentItems.push(
      {
        text: 'Preparación',
        font: 'Lora',
        bold: true,
        fontSize: 17,
        color: COLORS.oliva,
        margin: [0, 0, 0, 10] as [number, number, number, number],
        keepWithNext: true,
      },
      ...stepsList,
    );

    // ── FOOTER ──────────────────────────────────────────────
    const footer = (_currentPage: number, pageCount: number) => ({
      stack: [
        {
          canvas: [
            {
              type: 'line',
              x1: 50,
              y1: 0,
              x2: CONTENT_WIDTH,
              y2: 0,
              lineWidth: 0.5,
              lineColor: COLORS.bege,
            },
          ],
        },
        {
          columns: [
            {
              text: 'OLEA',
              font: 'Lora',
              bold: true,
              fontSize: 8,
              color: COLORS.footer,
              margin: [50, 6, 0, 0] as [number, number, number, number],
            },
            {
              text: 'generado con OLEA',
              font: 'Poppins',
              fontSize: 7,
              color: COLORS.footer,
              margin: [8, 7, 0, 0] as [number, number, number, number],
            },
            {
              text: new Date().toLocaleDateString('es-ES', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              }),
              font: 'Poppins',
              fontSize: 7,
              color: COLORS.footer,
              alignment: 'right',
              margin: [0, 7, 50, 0] as [number, number, number, number],
            },
          ],
          margin: [0, 0, 0, 0] as [number, number, number, number],
        },
      ],
      margin: [0, 0, 0, 0] as [number, number, number, number],
    });

    return {
      pageSize: 'A4',
      pageMargins: [50, 50, 50, 60] as [number, number, number, number],
      defaultStyle: { font: 'Poppins', color: COLORS.olivaDark },
      content: contentItems,
      footer,
    };
  }

  /** Convierte las marcas de formato en trozos de texto con estilo para pdfmake. */
  private richText(text: string, style: Record<string, unknown> = {}): Record<string, unknown>[] {
    const match = FORMAT.exec(text);
    if (!match) return text ? [{ text, ...style }] : [];
    const [whole, boldItalic, bold, strike, italic] = match;
    const added =
      boldItalic !== undefined
        ? { bold: true, italics: true }
        : bold !== undefined
          ? { bold: true }
          : strike !== undefined
            ? { decoration: 'lineThrough' }
            : { italics: true };
    return [
      ...this.richText(text.slice(0, match.index), style),
      ...this.richText(boldItalic ?? bold ?? strike ?? italic, { ...style, ...added }),
      ...this.richText(text.slice(match.index + whole.length), style),
    ];
  }

  private formatDuration(totalSeconds: number): string {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return [hours && `${hours} h`, minutes && `${minutes} min`, seconds && `${seconds} s`]
      .filter(Boolean)
      .join(' ');
  }

  private stripHtml(html: string): string {
    if (!html) return '';
    return html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
}
