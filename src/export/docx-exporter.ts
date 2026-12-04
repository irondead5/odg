import fs from 'node:fs/promises';
import path from 'node:path';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from 'docx';

const NAVY = '1B365D';
const ACCENT = '0284C7';
const MUTED = '475569';
const BORDER_COLOR = 'CBD5E1';
const LIGHT_BG = 'F8FAFC';
const CODE_BG = 'F1F5F9';

interface ImageDimensions {
  width: number;
  height: number;
  type: 'png' | 'jpg' | 'gif' | 'bmp';
}

function detectImageDimensions(buf: Buffer, ext: string): ImageDimensions {
  const lower = ext.toLowerCase();
  let type: ImageDimensions['type'] = 'png';
  if (lower === '.jpg' || lower === '.jpeg') type = 'jpg';
  else if (lower === '.gif') type = 'gif';
  else if (lower === '.bmp') type = 'bmp';

  // PNG: signature 89 50 4E 47 0D 0A 1A 0A, IHDR width@16, height@20
  if (type === 'png' && buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height, type };
  }

  // GIF: width@6, height@8 (LE)
  if (type === 'gif' && buf.length >= 10 && buf[0] === 0x47 && buf[1] === 0x49) {
    const width = buf.readUInt16LE(6);
    const height = buf.readUInt16LE(8);
    if (width > 0 && height > 0) return { width, height, type };
  }

  // JPEG: scan SOF0/SOF2 markers
  if (type === 'jpg' && buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = buf[offset + 1];
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        const height = buf.readUInt16BE(offset + 5);
        const width = buf.readUInt16BE(offset + 7);
        if (width > 0 && height > 0) return { width, height, type };
        break;
      }
      if (offset + 3 >= buf.length) break;
      const segLen = buf.readUInt16BE(offset + 2);
      if (segLen < 2) break;
      offset += 2 + segLen;
    }
  }

  return { width: 1280, height: 720, type };
}

function fitDimensions(width: number, height: number, maxW = 560, maxH = 380) {
  const ratio = Math.min(maxW / width, maxH / height, 1);
  return {
    width: Math.max(80, Math.round(width * ratio)),
    height: Math.max(60, Math.round(height * ratio))
  };
}

function parseInlineRuns(text: string, defaultColor = '1E293B', baseSize = 21): TextRun[] {
  const runs: TextRun[] = [];
  // Matches **bold**, *italic*, `code`, or plain text
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      runs.push(
        new TextRun({
          text: text.slice(lastIndex, match.index),
          font: 'Calibri',
          size: baseSize,
          color: defaultColor
        })
      );
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      runs.push(
        new TextRun({
          text: token.slice(2, -2),
          bold: true,
          font: 'Calibri',
          size: baseSize,
          color: defaultColor
        })
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      runs.push(
        new TextRun({
          text: token.slice(1, -1),
          italics: true,
          font: 'Calibri',
          size: baseSize,
          color: defaultColor
        })
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      runs.push(
        new TextRun({
          text: token.slice(1, -1),
          font: 'Consolas',
          size: baseSize - 2,
          color: '0F172A',
          shading: {
            type: ShadingType.CLEAR,
            fill: CODE_BG
          }
        })
      );
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    runs.push(
      new TextRun({
        text: text.slice(lastIndex),
        font: 'Calibri',
        size: baseSize,
        color: defaultColor
      })
    );
  }

  if (runs.length === 0) {
    runs.push(new TextRun({ text: '', font: 'Calibri', size: baseSize }));
  }

  return runs;
}

async function resolveImagePath(
  imgSrc: string,
  odgDir: string,
  docFileDir?: string
): Promise<string | null> {
  const cleanSrc = decodeURIComponent(imgSrc.trim().split('?')[0]);
  const resolvedOdg = path.resolve(odgDir);

  let candidate: string | null = null;
  if (cleanSrc.startsWith('/api/screenshot/')) {
    const rel = cleanSrc.replace('/api/screenshot/', '');
    candidate = path.resolve(odgDir, 'screenshots', path.basename(rel));
  } else if (cleanSrc.startsWith('/api/asset/')) {
    const rel = cleanSrc.replace('/api/asset/', '');
    candidate = path.resolve(odgDir, 'assets', rel);
  } else if (!cleanSrc.startsWith('http://') && !cleanSrc.startsWith('https://')) {
    const base = docFileDir || path.join(odgDir, 'human');
    candidate = path.resolve(base, cleanSrc);
  }

  if (!candidate) return null;
  if (!candidate.startsWith(resolvedOdg)) return null;

  try {
    await fs.access(candidate);
    return candidate;
  } catch {
    return null;
  }
}

function buildTable(rows: string[][]): Table {
  const colCount = Math.max(...rows.map((r) => r.length), 1);

  const tableRows = rows.map((cells, rowIdx) => {
    const isHeader = rowIdx === 0;
    const padded = Array.from({ length: colCount }, (_, i) => cells[i] ?? '');

    return new TableRow({
      tableHeader: isHeader,
      children: padded.map(
        (cellText) =>
          new TableCell({
            shading: {
              type: ShadingType.CLEAR,
              fill: isHeader ? NAVY : rowIdx % 2 === 0 ? LIGHT_BG : 'FFFFFF'
            },
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
              left: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR },
              right: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR }
            },
            children: [
              new Paragraph({
                spacing: { before: 20, after: 20 },
                children: parseInlineRuns(
                  cellText.trim(),
                  isHeader ? 'FFFFFF' : '1E293B',
                  isHeader ? 20 : 19
                )
              })
            ]
          })
      )
    });
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: tableRows
  });
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(trimmed);
}

export async function markdownToDocxBuffer(
  markdown: string,
  options: {
    odgDir: string;
    docTitle: string;
    docFileDir?: string;
  }
): Promise<Buffer> {
  const { odgDir, docTitle, docFileDir } = options;
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const children: Array<Paragraph | Table> = [];

  let i = 0;
  let inCodeBlock = false;
  let codeLang = '';
  let codeLines: string[] = [];

  const flushCodeBlock = () => {
    const label = codeLang.toLowerCase() === 'mermaid'
      ? 'Diagrama Mermaid (visualizable en odg ui)'
      : codeLang
        ? `Código (${codeLang})`
        : 'Bloque de código';

    children.push(
      new Paragraph({
        spacing: { before: 120, after: 40 },
        children: [
          new TextRun({
            text: label,
            bold: true,
            font: 'Calibri',
            size: 18,
            color: ACCENT
          })
        ]
      })
    );

    for (const cl of codeLines) {
      children.push(
        new Paragraph({
          spacing: { before: 0, after: 0, line: 240 },
          indent: { left: 160, right: 160 },
          shading: { type: ShadingType.CLEAR, fill: CODE_BG },
          children: [
            new TextRun({
              text: cl || ' ',
              font: 'Consolas',
              size: 17,
              color: '0F172A'
            })
          ]
        })
      );
    }
    children.push(new Paragraph({ spacing: { before: 0, after: 100 } }));
  };

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Skip HTML comments like <!-- odg:refs:start -->
    if (!inCodeBlock && /^<!--.*-->$/.test(trimmed)) {
      i++;
      continue;
    }

    // Fenced code blocks
    if (trimmed.startsWith('```')) {
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeLang = trimmed.slice(3).trim();
        codeLines = [];
      } else {
        inCodeBlock = false;
        flushCodeBlock();
        codeLang = '';
        codeLines = [];
      }
      i++;
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      i++;
      continue;
    }

    // Empty line
    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(trimmed)) {
      children.push(
        new Paragraph({
          spacing: { before: 120, after: 120 },
          border: {
            bottom: { style: BorderStyle.SINGLE, size: 6, color: BORDER_COLOR }
          }
        })
      );
      i++;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      const headingLevels = [
        HeadingLevel.HEADING_1,
        HeadingLevel.HEADING_2,
        HeadingLevel.HEADING_3,
        HeadingLevel.HEADING_4
      ];
      const sizes = [32, 26, 23, 21];

      children.push(
        new Paragraph({
          heading: headingLevels[level - 1],
          spacing: { before: level === 1 ? 240 : 200, after: 100 },
          border:
            level <= 2
              ? { bottom: { style: BorderStyle.SINGLE, size: 6, color: level === 1 ? NAVY : BORDER_COLOR } }
              : undefined,
          children: [
            new TextRun({
              text,
              bold: true,
              font: 'Calibri',
              size: sizes[level - 1],
              color: level <= 2 ? NAVY : '1E3A5F'
            })
          ]
        })
      );
      i++;
      continue;
    }

    // Markdown Image: ![alt](src)
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      const alt = imgMatch[1].trim();
      const src = imgMatch[2].trim();
      const imgPath = await resolveImagePath(src, odgDir, docFileDir);

      if (imgPath) {
        try {
          const buf = await fs.readFile(imgPath);
          const ext = path.extname(imgPath).toLowerCase();
          if (['.png', '.jpg', '.jpeg', '.gif', '.bmp'].includes(ext)) {
            const dims = detectImageDimensions(buf, ext);
            const fitted = fitDimensions(dims.width, dims.height);

            children.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 140, after: 60 },
                children: [
                  new ImageRun({
                    data: buf,
                    type: dims.type,
                    transformation: {
                      width: fitted.width,
                      height: fitted.height
                    }
                  })
                ]
              })
            );

            // Check if the very next line is already an italic caption; if not, print alt as caption
            const nextTrimmed = (lines[i + 1] || '').trim();
            const nextIsCaption = /^\*[^*]+\*$/.test(nextTrimmed);
            if (!nextIsCaption && alt) {
              children.push(
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 20, after: 140 },
                  children: [
                    new TextRun({
                      text: alt,
                      italics: true,
                      font: 'Calibri',
                      size: 18,
                      color: MUTED
                    })
                  ]
                })
              );
            }
            i++;
            continue;
          }
        } catch {
          // Fall through to placeholder
        }
      }

      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 100, after: 100 },
          shading: { type: ShadingType.CLEAR, fill: LIGHT_BG },
          border: {
            top: { style: BorderStyle.DASHED, size: 4, color: BORDER_COLOR },
            bottom: { style: BorderStyle.DASHED, size: 4, color: BORDER_COLOR },
            left: { style: BorderStyle.DASHED, size: 4, color: BORDER_COLOR },
            right: { style: BorderStyle.DASHED, size: 4, color: BORDER_COLOR }
          },
          children: [
            new TextRun({
              text: `[Imagen: ${alt || src} — archivo no encontrado en .odg/screenshots/]`,
              italics: true,
              font: 'Calibri',
              size: 18,
              color: MUTED
            })
          ]
        })
      );
      i++;
      continue;
    }

    // Markdown Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const tableRows: string[][] = [splitTableRow(trimmed)];
      i += 2; // Skip header + separator
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        tableRows.push(splitTableRow(lines[i]));
        i++;
      }
      children.push(buildTable(tableRows));
      children.push(new Paragraph({ spacing: { before: 60, after: 100 } }));
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteText = trimmed.replace(/^>\s?/, '');
      children.push(
        new Paragraph({
          spacing: { before: 80, after: 80 },
          indent: { left: 260, right: 160 },
          shading: { type: ShadingType.CLEAR, fill: LIGHT_BG },
          border: {
            left: { style: BorderStyle.SINGLE, size: 18, color: ACCENT }
          },
          children: parseInlineRuns(quoteText, '334155', 20)
        })
      );
      i++;
      continue;
    }

    // Unordered list item (supports indentation)
    const ulMatch = line.match(/^(\s*)[*-]\s+(.*)$/);
    if (ulMatch) {
      const indentSpaces = ulMatch[1].length;
      const level = Math.min(2, Math.floor(indentSpaces / 2));
      children.push(
        new Paragraph({
          spacing: { before: 30, after: 50 },
          indent: { left: 360 + level * 260, hanging: 180 },
          children: [
            new TextRun({ text: level === 0 ? '•  ' : '◦  ', bold: true, font: 'Calibri', size: 21, color: ACCENT }),
            ...parseInlineRuns(ulMatch[2].trim())
          ]
        })
      );
      i++;
      continue;
    }

    // Ordered list item
    const olMatch = line.match(/^(\s*)(\d+\.)\s+(.*)$/);
    if (olMatch) {
      const indentSpaces = olMatch[1].length;
      const level = Math.min(2, Math.floor(indentSpaces / 2));
      children.push(
        new Paragraph({
          spacing: { before: 30, after: 50 },
          indent: { left: 360 + level * 260, hanging: 240 },
          children: [
            new TextRun({ text: `${olMatch[2]} `, bold: true, font: 'Calibri', size: 21, color: NAVY }),
            ...parseInlineRuns(olMatch[3].trim())
          ]
        })
      );
      i++;
      continue;
    }

    // Italic standalone caption line right after an image (e.g. *Figura 1.1. ...*)
    if (/^\*Figura\s+.*\*$/.test(trimmed) || /^\*Ilustraci[oó]n\s+.*\*$/.test(trimmed)) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 20, after: 140 },
          children: [
            new TextRun({
              text: trimmed.slice(1, -1),
              italics: true,
              font: 'Calibri',
              size: 18,
              color: MUTED
            })
          ]
        })
      );
      i++;
      continue;
    }

    // Normal paragraph
    children.push(
      new Paragraph({
        spacing: { before: 40, after: 100, line: 276 },
        children: parseInlineRuns(trimmed)
      })
    );
    i++;
  }

  const doc = new Document({
    creator: 'Open Docs Gen (odg)',
    title: docTitle,
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1100, bottom: 1100, left: 1100, right: 1100 }
          }
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `${docTitle}  |  Open Docs Gen`,
                    font: 'Calibri',
                    size: 16,
                    color: MUTED
                  })
                ]
              })
            ]
          })
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: 'Página ', font: 'Calibri', size: 16, color: MUTED }),
                  new TextRun({ children: [PageNumber.CURRENT], font: 'Calibri', size: 16, color: MUTED }),
                  new TextRun({ text: ' de ', font: 'Calibri', size: 16, color: MUTED }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: 'Calibri', size: 16, color: MUTED })
                ]
              })
            ]
          })
        },
        children
      }
    ]
  });

  return await Packer.toBuffer(doc);
}
