import { defineCommand } from 'citty';
import pc from 'picocolors';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { buildUserManualTemplate } from '../../catalog/user-manual-template.js';
import { buildUiScreensTemplate } from '../../catalog/ui-screens-template.js';
import { buildBusinessProcessesTemplate } from '../../catalog/business-processes-template.js';
import { buildQaTestPlanTemplate } from '../../catalog/qa-test-plan-template.js';
import { markdownToDocxBuffer } from '../../export/docx-exporter.js';

const IMAGE_MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml'
};

function safeResolveInside(baseDir: string, relativePath: string): string | null {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(baseDir, relativePath);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return resolvedTarget;
}

export const uiCommand = defineCommand({
  meta: {
    name: 'ui',
    description: 'Launch the ODG Documentation WebApp & Viewer on localhost'
  },
  args: {
    port: {
      type: 'string',
      description: 'Port to listen on (default: 4321)',
      default: '4321'
    }
  },
  async run({ args }) {
    const port = parseInt(args.port || '4321', 10);
    const rootDir = process.cwd();
    const odgDir = path.join(rootDir, '.odg');

    const server = http.createServer(async (req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      const url = new URL(req.url || '/', `http://${req.headers.host}`);

      if (url.pathname === '/api/manifest') {
        try {
          const content = await fs.readFile(path.join(odgDir, 'radar-manifest.json'), 'utf-8');
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(content);
        } catch {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ summary: { coverage: { total: 0 } }, modules: {} }));
        }
        return;
      }

      if (url.pathname === '/api/blueprint') {
        try {
          const content = await fs.readFile(path.join(odgDir, 'blueprint.json'), 'utf-8');
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(content);
        } catch {
          res.writeHead(404);
          res.end(JSON.stringify({ error: 'blueprint.json not found' }));
        }
        return;
      }

      if (url.pathname === '/api/docs') {
        try {
          const humanDir = path.join(odgDir, 'human');
          await ensureScaffoldedDocs(odgDir, rootDir);
          const docs = await collectDocs(humanDir);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(docs));
        } catch {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify([]));
        }
        return;
      }

      if (url.pathname.startsWith('/api/screenshot/') || url.pathname.startsWith('/api/asset/')) {
        const isScreenshot = url.pathname.startsWith('/api/screenshot/');
        const rawRel = decodeURIComponent(
          url.pathname.replace(isScreenshot ? '/api/screenshot/' : '/api/asset/', '')
        );
        const baseDir = path.join(odgDir, isScreenshot ? 'screenshots' : 'assets');
        const imgPath = safeResolveInside(baseDir, rawRel);
        if (!imgPath) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        try {
          const ext = path.extname(imgPath).toLowerCase();
          const mime = IMAGE_MIME_TYPES[ext] || 'application/octet-stream';
          const imgBuf = await fs.readFile(imgPath);
          res.writeHead(200, {
            'Content-Type': mime,
            'Cache-Control': 'no-cache'
          });
          res.end(imgBuf);
        } catch {
          res.writeHead(404);
          res.end('Image not found');
        }
        return;
      }

      if (url.pathname.startsWith('/api/export/docx/')) {
        const docSubPath = decodeURIComponent(url.pathname.replace('/api/export/docx/', ''));
        const humanDir = path.join(odgDir, 'human');
        const docFilePath = safeResolveInside(humanDir, docSubPath);
        if (!docFilePath) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        try {
          const content = await fs.readFile(docFilePath, 'utf-8');
          const baseName = path.basename(docFilePath, '.md');
          const headingMatch = content.match(/^#\s+(.+)$/m);
          const docTitle = headingMatch ? headingMatch[1].trim() : baseName;
          const docxBuf = await markdownToDocxBuffer(content, {
            odgDir,
            docTitle,
            docFileDir: path.dirname(docFilePath)
          });
          const safeFileName = baseName.replace(/[^a-zA-Z0-9._-]/g, '_') + '.docx';
          res.writeHead(200, {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'Content-Disposition': `attachment; filename="${safeFileName}"`,
            'Content-Length': String(docxBuf.length)
          });
          res.end(docxBuf);
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Error al exportar documento a Word: ' + (err instanceof Error ? err.message : String(err)));
        }
        return;
      }

      if (url.pathname.startsWith('/api/export/md/')) {
        const docSubPath = decodeURIComponent(url.pathname.replace('/api/export/md/', ''));
        const humanDir = path.join(odgDir, 'human');
        const docFilePath = safeResolveInside(humanDir, docSubPath);
        if (!docFilePath) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        try {
          const content = await fs.readFile(docFilePath, 'utf-8');
          const baseName = path.basename(docFilePath, '.md');
          const safeFileName = baseName.replace(/[^a-zA-Z0-9._-]/g, '_') + '.md';
          res.writeHead(200, {
            'Content-Type': 'text/markdown; charset=utf-8',
            'Content-Disposition': `attachment; filename="${safeFileName}"`
          });
          res.end(content);
        } catch {
          res.writeHead(404);
          res.end('Document not found');
        }
        return;
      }

      if (url.pathname.startsWith('/api/doc/')) {
        const docSubPath = decodeURIComponent(url.pathname.replace('/api/doc/', ''));
        const humanDir = path.join(odgDir, 'human');
        const docFilePath = safeResolveInside(humanDir, docSubPath);
        if (!docFilePath) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        try {
          const content = await fs.readFile(docFilePath, 'utf-8');
          res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end(content);
        } catch {
          res.writeHead(404);
          res.end('Document not found');
        }
        return;
      }

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(generateSpaHtml());
    });

    server.listen(port, () => {
      console.log(pc.bold('\n🌐 Open Docs Gen (`odg ui`) — Pro Portal'));
      console.log(`   ${pc.cyan(`http://localhost:${port}`)}`);
      console.log(pc.dim('   Presiona Ctrl+C para detener el servidor.\n'));
    });
  }
});

async function ensureScaffoldedDocs(odgDir: string, rootDir: string) {
  try {
    const blueprintPath = path.join(odgDir, 'blueprint.json');
    const rawBlueprint = await fs.readFile(blueprintPath, 'utf-8');
    const blueprint = JSON.parse(rawBlueprint);
    const docsConfig = blueprint.documents || {};
    const projectName = path.basename(rootDir);
    let discoveredModules: string[] = [];
    try {
      const manifestRaw = await fs.readFile(path.join(odgDir, 'radar-manifest.json'), 'utf-8');
      const manifest = JSON.parse(manifestRaw);
      discoveredModules = Object.keys(manifest.modules || {});
    } catch {}

    const scaffoldMap: Record<string, { relPath: string; content: string }> = {
      technical_sow: {
        relPath: '01-overview/technical-sow.md',
        content: `# Technical Scope of Work (SOW)

## 1. Executive Summary & Purpose
Este documento define el alcance técnico integral del sistema, arquitectura de micro-módulos, límites operativos y contratos de servicio.

## 2. Architecture & Design Patterns
- **Clean Architecture & Domain Isolation:** Módulos desacoplados en \`src/\`.
- **FastAPI Framework:** Routers independientes con AsyncSession de SQLAlchemy 2.0.
- **Auth0 IDP Integration:** Autenticación federada JWT con sincronización y rollback compensatorio.

## 3. Implemented Capabilities by Domain Module
| Dominio | Directorio | Capacidades y Entregables | Estado |
| :--- | :--- | :--- | :--- |
| **user** | \`src/user/\` | Auth0 sync, CRUD de perfil, dashboard-stats, goals y genres | ✅ Documentado |
| **nutrition** | \`src/nutrition/\` | Diet plans, meal catalogs, portion config, indications | 🔄 Módulo Activo |
| **training** | \`src/training/\` | Rutinas, ejercicios, secuencias, daily assignments | 🔄 Módulo Activo |
| **assessment** | \`src/assessment/\` | Evaluaciones antropométricas, timeline de medidas | 🔄 Módulo Activo |

## 4. External Integrations
- **Auth0 Management API:** Aprovisionamiento y eliminación de usuarios.
- **PostgreSQL Database:** Almacén relacional principal con soporte asyncpg.
`
      },
      requirements_srs: {
        relPath: '02-requirements/requirements-srs.md',
        content: `# Software Requirements Specification (SRS)

## 1. Actors & Access Roles
| Actor | Nivel de Acceso | Scopes / Permisos |
| :--- | :--- | :--- |
| **Registered User** | Usuario Final | Lectura/escritura de su propio perfil, consulta de dietas y rutinas asignadas |
| **Admin / Coach** | Staff Operativo | Gestión de catálogo de usuarios, asignación de planes y dashboard stats |

## 2. Functional Requirements Catalog (FR)
- **FR-USER-01 (Registro y Sync Atómico):** El sistema debe aprovisionar el usuario en Auth0 y crear la entidad en PostgreSQL. En caso de fallo en BD, debe eliminar la cuenta de Auth0 (Rollback compensatorio).
- **FR-USER-02 (Perfil & Onboarding):** El usuario debe poder actualizar su perfil (\`/user/me\`) e inicializar su estado en \`interface_status\`.
- **FR-NUTRI-01 (Planes Alimenticios):** El sistema debe permitir crear planes de dieta (\`/nutrition/diet-plan\`) con indicaciones y comidas asociadas.
- **FR-TRAIN-01 (Rutinas de Entrenamiento):** El coach debe poder configurar secuencias de entrenamiento y asignarlas al timeline del usuario.
- **FR-ASSESS-01 (Evaluaciones Físicas):** Registro histórico de peso, porcentaje de grasa y medidas antropométricas.
`
      },
      api_contracts: {
        relPath: '04-api/api-contracts.md',
        content: `# API & Contract Catalog

## 1. Endpoints Overview
| Método | Ruta | Dominio | Auth Guard | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| \`POST\` | \`/user/\` | user | Público | Registro y aprovisionamiento atómico |
| \`PUT\` | \`/user/me\` | user | Bearer JWT | Actualización de perfil del usuario autenticado |
| \`GET\` | \`/user/me\` | user | Bearer JWT | Consulta de perfil del usuario autenticado |
| \`GET\` | \`/user/users/catalog\` | user | Admin Guard | Catálogo paginado de usuarios |
| \`GET\` | \`/user/admin/dashboard-stats\` | user | Admin Guard | Métricas globales del Neural Command Center |
| \`POST\` | \`/nutrition/diet-plan\` | nutrition | Bearer JWT | Creación de plan de dieta |
| \`GET\` | \`/nutrition/diet-plan\` | nutrition | Bearer JWT | Listado de planes alimenticios |
| \`POST\` | \`/training/training-sequence\` | training | Bearer JWT | Creación de secuencia de ejercicios |
| \`POST\` | \`/assessment/\` | assessment | Bearer JWT | Creación de evaluación nutricional |
`
      },
      data_dictionary: {
        relPath: '05-data/data-dictionary.md',
        content: `# Database & Data Dictionary

## 1. Data Model Overview
El modelo de datos está construido en PostgreSQL mediante SQLAlchemy 2.0 y asyncpg, con migraciones gestionadas por Alembic.

## 2. Core Tables & Column Specifications
### Tabla: \`user\`
- \`id\` (VARCHAR, PK): Identificador federado de Auth0 (\`auth0|uuid\`).
- \`name\` (VARCHAR): Nombre completo del usuario.
- \`weight\` (NUMERIC): Peso corporal en kilogramos.
- \`size\` (NUMERIC): Altura / estatura en centímetros.
- \`email\` (VARCHAR): Correo electrónico único.
- \`phone_number\` (VARCHAR): Teléfono de contacto.
- \`genre_id\` (UUID, FK -> \`genre.id\`): Género biológico.
- \`goal_id\` (UUID, FK -> \`goal.id\`): Objetivo físico principal.

### Tabla: \`genre\` & \`goal\`
- Catálogos normalizados para clasificación biológica y metas de acondicionamiento físico.

### Tabla: \`interface_status\`
- Flags de progreso de onboarding: \`has_completed_profile\`, \`has_completed_nutritional_assessment\`, \`has_completed_daily_workout_assignment\`.
`
      },
      env_runbook: {
        relPath: '06-ops/env-runbook.md',
        content: `# Operational Runbook & Environment Matrix

## 1. Environment Variables Catalog
| Variable | Tipo | Requerida | Propósito & Impacto |
| :--- | :--- | :--- | :--- |
| \`APP_DB\` | String | Sí | Cadena de conexión PostgreSQL (\`postgresql+psycopg://...\` o asyncpg) |
| \`AUTH0_DOMAIN\` | String | Sí | Dominio de tenant en Auth0 |
| \`AUTH0_AUDIENCE\` | String | Sí | Identificador de audiencia de la API en Auth0 |
| \`AUTH0_MANAGEMENT_CLIENT_ID\` | String | Sí | Client ID de la Management API de Auth0 |
| \`AUTH0_MANAGEMENT_CLIENT_SECRET\` | String | Sí | Client Secret de la Management API de Auth0 |
| \`PAGINATION_MAX_SIZE\` | Integer | Sí | Límite máximo de elementos por página en consultas |

## 2. Local Startup Guide
\`\`\`bash
# 1. Clonar y crear entorno virtual
python3 -m venv venv && source venv/bin/activate

# 2. Instalar dependencias
pip install -r requirements.txt

# 3. Iniciar servidor FastAPI
uvicorn src.main:app --reload --port 8000
\`\`\`
`
      },
      user_manual: {
        relPath: '11-manuals/manual-de-usuario.md',
        content: buildUserManualTemplate(projectName, discoveredModules)
      },
      ui_screens: {
        relPath: '10-entregables/interfaz-grafica.md',
        content: buildUiScreensTemplate(projectName, discoveredModules)
      },
      business_processes: {
        relPath: '10-entregables/procesos-de-negocio.md',
        content: buildBusinessProcessesTemplate(projectName, discoveredModules)
      },
      qa_test_plan: {
        relPath: '10-entregables/plan-de-pruebas.md',
        content: buildQaTestPlanTemplate(projectName, discoveredModules)
      }
    };

    if (docsConfig.user_manual || docsConfig.ui_screens) {
      await fs.mkdir(path.join(odgDir, 'screenshots'), { recursive: true });
    }

    for (const [docKey, info] of Object.entries(scaffoldMap)) {
      if (docsConfig[docKey]) {
        const fullDocPath = path.join(odgDir, 'human', info.relPath);
        try {
          await fs.access(fullDocPath);
        } catch {
          await fs.mkdir(path.dirname(fullDocPath), { recursive: true });
          await fs.writeFile(fullDocPath, info.content, 'utf-8');
        }
      }
    }
  } catch {
    // Ignore blueprint read errors
  }
}

async function collectDocs(dir: string, baseDir: string = dir): Promise<Array<{ path: string; name: string; category: string }>> {
  const result: Array<{ path: string; name: string; category: string }> = [];
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        const sub = await collectDocs(fullPath, baseDir);
        result.push(...sub);
      } else if (entry.name.endsWith('.md')) {
        const relative = path.relative(baseDir, fullPath);
        const parts = relative.split(path.sep);
        const category = parts.length > 1 ? parts[0] : 'general';
        result.push({
          path: relative,
          name: entry.name.replace(/\.md$/, ''),
          category
        });
      }
    }
  } catch {
    // ignore
  }
  return result;
}

function generateSpaHtml(): string {
  return `<!DOCTYPE html>
<html lang="es" class="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Open Docs Gen — Architecture Portal Pro</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          fontFamily: {
            sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
            mono: ['"JetBrains Mono"', 'monospace']
          }
        }
      }
    }
  </script>
  <script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/svg-pan-zoom@3.6.1/dist/svg-pan-zoom.min.js"></script>
  <script type="module">
    import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
    window.mermaid = mermaid;
    mermaid.initialize({
      startOnLoad: false,
      theme: 'dark',
      fontFamily: '"Plus Jakarta Sans", sans-serif',
      fontSize: 14,
      themeVariables: {
        darkMode: true,
        background: '#090e1a',
        mainBkg: '#131b2e',
        nodeBorder: '#38bdf8',
        lineColor: '#38bdf8',
        textColor: '#ffffff',
        actorBorder: '#38bdf8',
        actorBkg: '#131b2e',
        actorTextColor: '#ffffff',
        actorLineColor: '#38bdf8',
        signalColor: '#38bdf8',
        signalTextColor: '#ffffff',
        labelBoxBkgColor: '#131b2e',
        labelBoxBorderColor: '#38bdf8',
        labelTextColor: '#ffffff',
        loopTextColor: '#38bdf8'
      }
    });
  </script>
  <link id="gh-markdown-css" rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/github-markdown-css/5.5.1/github-markdown-dark.min.css">
  <style>
    body {
      font-family: 'Plus Jakarta Sans', sans-serif;
    }
    .markdown-body {
      background-color: transparent !important;
      color: #cbd5e1 !important;
      font-size: 1.05rem !important;
      line-height: 1.75 !important;
    }
    .markdown-body h1 {
      font-size: 2.35rem !important;
      font-weight: 800 !important;
      letter-spacing: -0.03em !important;
      color: #f8fafc !important;
      border-bottom: 1px solid #1e293b !important;
      padding-bottom: 0.8rem !important;
      margin-bottom: 1.8rem !important;
    }
    .markdown-body h2 {
      font-size: 1.65rem !important;
      font-weight: 700 !important;
      letter-spacing: -0.02em !important;
      color: #f1f5f9 !important;
      border-bottom: 1px solid #1e293b !important;
      padding-bottom: 0.5rem !important;
      margin-top: 2.5rem !important;
      margin-bottom: 1.2rem !important;
    }
    .markdown-body h3 {
      font-size: 1.35rem !important;
      font-weight: 600 !important;
      color: #e2e8f0 !important;
      margin-top: 1.8rem !important;
      margin-bottom: 0.8rem !important;
    }
    .markdown-body p, .markdown-body li {
      font-size: 1.05rem !important;
      color: #cbd5e1 !important;
    }
    .markdown-body pre {
      background-color: #0d1322 !important;
      border: 1px solid #1e293b !important;
      border-radius: 0.75rem !important;
      padding: 1rem 1.25rem !important;
      font-size: 0.95rem !important;
    }

    /* Card Preview container */
    .mermaid-card {
      position: relative;
      background: #0d1424;
      border: 1px solid #1e293b;
      border-radius: 1rem;
      margin: 2.2rem 0;
      overflow: hidden;
      cursor: pointer;
      box-shadow: 0 10px 30px -10px rgba(0, 0, 0, 0.6);
      transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .mermaid-card:hover {
      border-color: #38bdf8;
      box-shadow: 0 15px 35px -5px rgba(56, 189, 248, 0.25);
      transform: translateY(-2px);
    }
    .mermaid-card:hover .mermaid-overlay {
      opacity: 1;
    }
    .mermaid-card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.85rem 1.25rem;
      background: #111827;
      border-bottom: 1px solid #1e293b;
    }
    .mermaid-card-body {
      background: #090e1a !important;
      padding: 2.5rem 1.5rem;
      min-height: 280px;
      max-height: 520px;
      overflow: hidden;
      display: flex;
      justify-content: center;
      align-items: center;
    }
    .mermaid-card-body svg {
      max-width: 100% !important;
      height: auto !important;
      max-height: 460px !important;
      display: block;
      background: transparent !important;
    }

    .mermaid-overlay {
      position: absolute;
      inset: 0;
      background: rgba(9, 14, 26, 0.7);
      backdrop-filter: blur(2px);
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0;
      transition: opacity 0.2s ease;
      pointer-events: none;
    }

    /* Modal Fullscreen: EXACT SAME CANONICAL BG #090e1a */
    #zoom-modal.active {
      display: flex !important;
    }
    #modal-viewport-box {
      background: #090e1a !important;
      border: 1px solid #1e293b;
      border-radius: 1rem;
      box-shadow: inset 0 2px 20px rgba(0, 0, 0, 0.5);
    }
    #modal-body {
      background: #090e1a !important;
      width: 100%;
      height: 100%;
    }
    #modal-body svg {
      background: transparent !important;
    }

    /* UNIVERSAL GUARANTEE: NEVER BLACK LINES OR TEXT, ALWAYS CYAN & BLUE #38bdf8 / #60a5fa */
    /* 1. Text contrast halo: 4.5px dark halo behind every letter so lines/shapes never cut through text */
    svg text,
    svg.mermaid text,
    #modal-body svg text,
    svg text tspan,
    #modal-body svg text tspan,
    .messageText,
    .labelText,
    .edgeLabel {
      fill: #ffffff !important;
      font-size: 14px !important;
      font-weight: 600 !important;
      font-family: 'Plus Jakarta Sans', sans-serif !important;
      paint-order: stroke fill !important;
      stroke: #090e1a !important;
      stroke-width: 4.5px !important;
      stroke-linejoin: round !important;
      stroke-linecap: round !important;
    }

    /* 2. Specific Line Elements (Never blanket 'path' to avoid distorting shapes/markers) */
    svg .edgePath .path,
    #modal-body svg .edgePath .path,
    svg .flowchart-link,
    #modal-body svg .flowchart-link,
    svg .messageLine0,
    svg .messageLine1,
    #modal-body svg .messageLine0,
    #modal-body svg .messageLine1,
    svg .er.relationshipLine,
    #modal-body svg .er.relationshipLine,
    svg .relationshipLine,
    #modal-body svg .relationshipLine,
    svg line,
    #modal-body svg line {
      stroke: #38bdf8 !important;
      stroke-width: 2px !important;
    }

    /* Arrow markers */
    svg marker path,
    #modal-body svg marker path,
    svg .arrowheadPath,
    #modal-body svg .arrowheadPath {
      fill: #38bdf8 !important;
      stroke: #38bdf8 !important;
    }

    /* All Nodes & Shapes (Rectangles, Circles, Polygons, Actors) */
    svg .node rect,
    #modal-body svg .node rect,
    svg .node circle,
    #modal-body svg .node circle,
    svg .node polygon,
    #modal-body svg .node polygon,
    svg rect.actor,
    #modal-body rect.actor,
    svg .actor > rect,
    #modal-body .actor > rect,
    svg .er.entityBox,
    #modal-body .er.entityBox {
      fill: #131b2e !important;
      stroke: #38bdf8 !important;
      stroke-width: 2px !important;
    }

    /* Subgraphs / Domain Clusters */
    svg .cluster rect,
    #modal-body svg .cluster rect {
      fill: #0f172a !important;
      stroke: #38bdf8 !important;
      stroke-width: 1.5px !important;
      fill-opacity: 0.8 !important;
    }
    svg .cluster text,
    #modal-body svg .cluster text,
    svg .cluster span,
    #modal-body svg .cluster span {
      fill: #93c5fd !important;
      color: #93c5fd !important;
      font-weight: 700 !important;
    }

    /* ERD Cardinality Circles (Hollow circle matching canvas background with blue border) */
    svg .er circle,
    #modal-body svg .er circle,
    svg [class*="relationship"] circle,
    #modal-body svg [class*="relationship"] circle {
      fill: #090e1a !important;
      stroke: #38bdf8 !important;
      stroke-width: 2px !important;
    }

    /* Actor vertical line (dotted blue) */
    svg line.actor-line,
    #modal-body line.actor-line {
      stroke: #60a5fa !important;
      stroke-width: 1.5px !important;
      stroke-dasharray: 4, 4 !important;
    }

    /* Alt / Loop boxes */
    svg rect.labelBox,
    #modal-body rect.labelBox {
      fill: #131b2e !important;
      stroke: #60a5fa !important;
    }
    svg .loopLine,
    #modal-body .loopLine {
      stroke: #60a5fa !important;
      stroke-dasharray: 4, 4 !important;
    }
    svg .loopText,
    #modal-body .loopText {
      fill: #38bdf8 !important;
    }

    /* Edge Labels & Pills */
    svg .edgeLabel,
    #modal-body svg .edgeLabel,
    svg .edgeLabel span,
    #modal-body svg .edgeLabel span,
    svg .edgeLabel p,
    #modal-body svg .edgeLabel p,
    svg .relationshipLabel,
    #modal-body svg .relationshipLabel {
      color: #ffffff !important;
      background-color: #090e1a !important;
      background: #090e1a !important;
      padding: 2px 6px !important;
      border-radius: 4px !important;
      border: 1px solid #1e293b !important;
    }

    /* ERD Tables */
    svg .er.attributeBoxOdd,
    #modal-body .er.attributeBoxOdd {
      fill: #131b2e !important;
    }
    svg .er.attributeBoxEven,
    #modal-body .er.attributeBoxEven {
      fill: #0c1220 !important;
    }
    svg .er.relationshipLine,
    #modal-body .er.relationshipLine {
      stroke: #38bdf8 !important;
      stroke-width: 2px !important;
    }

    /* Scrollbars */
    ::-webkit-scrollbar { width: 7px; height: 7px; }
    ::-webkit-scrollbar-track { background: #080c16; }
    ::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 4px; }
    ::-webkit-scrollbar-thumb:hover { background: #334155; }

    /* Light Mode Theme Overrides */
    html:not(.dark) body {
      background-color: #f8fafc !important;
      color: #0f172a !important;
    }
    html:not(.dark) header {
      background-color: rgba(255, 255, 255, 0.94) !important;
      border-color: #e2e8f0 !important;
    }
    html:not(.dark) header h1 {
      color: #0f172a !important;
    }
    html:not(.dark) header p {
      color: #475569 !important;
    }
    html:not(.dark) #topbar-tip {
      background-color: #f1f5f9 !important;
      border-color: #cbd5e1 !important;
      color: #334155 !important;
    }
    html:not(.dark) #topbar-tip .text-cyan-400 {
      color: #0284c7 !important;
    }
    html:not(.dark) #coverage-badge {
      background-color: #eff6ff !important;
      border-color: #bfdbfe !important;
      color: #1d4ed8 !important;
    }
    html:not(.dark) #theme-toggle-btn {
      background-color: #f1f5f9 !important;
      border-color: #cbd5e1 !important;
      color: #1e293b !important;
    }
    html:not(.dark) #theme-toggle-btn:hover {
      background-color: #e2e8f0 !important;
      color: #0f172a !important;
    }
    html:not(.dark) aside {
      background-color: #ffffff !important;
      border-color: #e2e8f0 !important;
    }
    html:not(.dark) #metrics-card {
      background: linear-gradient(to bottom, #f8fafc, #f1f5f9) !important;
      border-color: #cbd5e1 !important;
    }
    html:not(.dark) #metrics-card .text-slate-400,
    html:not(.dark) #summary-info .text-slate-300 {
      color: #475569 !important;
    }
    html:not(.dark) #summary-info .text-white {
      color: #0f172a !important;
    }
    html:not(.dark) #summary-info .border-slate-800\/80 {
      border-color: #e2e8f0 !important;
    }
    html:not(.dark) #docs-list > div {
      color: #475569 !important;
      border-color: #e2e8f0 !important;
    }
    html:not(.dark) #docs-list button {
      color: #334155 !important;
    }
    html:not(.dark) #docs-list button:hover {
      background-color: #f1f5f9 !important;
      color: #0f172a !important;
    }
    html:not(.dark) #docs-list button.active-doc-btn {
      background-color: #eff6ff !important;
      color: #1d4ed8 !important;
      border-color: #93c5fd !important;
    }
    html:not(.dark) main {
      background-color: #f8fafc !important;
    }
    html:not(.dark) #doc-toolbar {
      background-color: #ffffff !important;
      border-color: #cbd5e1 !important;
    }
    html:not(.dark) #doc-toolbar #active-doc-path {
      color: #334155 !important;
    }
    html:not(.dark) #doc-toolbar button.secondary-dl-btn {
      background-color: #f1f5f9 !important;
      border-color: #cbd5e1 !important;
      color: #1e293b !important;
    }
    html:not(.dark) #doc-toolbar button.secondary-dl-btn:hover {
      background-color: #e2e8f0 !important;
    }
    html:not(.dark) #doc-toolbar button.primary-dl-btn {
      background-color: #eff6ff !important;
      border-color: #93c5fd !important;
      color: #1d4ed8 !important;
    }
    html:not(.dark) #doc-toolbar button.primary-dl-btn:hover {
      background-color: #dbeafe !important;
    }
    html:not(.dark) #download-dropdown {
      background-color: #ffffff !important;
      border-color: #cbd5e1 !important;
    }
    html:not(.dark) #download-dropdown .border-slate-800 {
      border-color: #e2e8f0 !important;
    }
    html:not(.dark) #download-dropdown button:hover {
      background-color: #f1f5f9 !important;
    }
    html:not(.dark) #download-dropdown .text-white {
      color: #0f172a !important;
    }
    html:not(.dark) #download-dropdown .text-cyan-300 {
      color: #0284c7 !important;
    }
    html:not(.dark) .markdown-body {
      color: #1e293b !important;
    }
    html:not(.dark) .markdown-body h1 {
      color: #0f172a !important;
      border-bottom-color: #cbd5e1 !important;
    }
    html:not(.dark) .markdown-body h2 {
      color: #1e293b !important;
      border-bottom-color: #e2e8f0 !important;
    }
    html:not(.dark) .markdown-body h3,
    html:not(.dark) .markdown-body h4 {
      color: #1e3a5f !important;
    }
    html:not(.dark) .markdown-body p,
    html:not(.dark) .markdown-body li,
    html:not(.dark) .markdown-body td {
      color: #334155 !important;
    }
    html:not(.dark) .markdown-body strong {
      color: #0f172a !important;
    }
    html:not(.dark) .markdown-body table tr {
      background-color: #ffffff !important;
      border-color: #cbd5e1 !important;
    }
    html:not(.dark) .markdown-body table tr:nth-child(2n) {
      background-color: #f8fafc !important;
    }
    html:not(.dark) .markdown-body table th {
      background-color: #1b365d !important;
      color: #ffffff !important;
      border-color: #1b365d !important;
    }
    html:not(.dark) .markdown-body table td {
      border-color: #cbd5e1 !important;
    }
    html:not(.dark) .markdown-body code:not(pre code) {
      background-color: #e2e8f0 !important;
      color: #0f172a !important;
    }
    html:not(.dark) .markdown-body pre {
      background-color: #f1f5f9 !important;
      border-color: #cbd5e1 !important;
      color: #0f172a !important;
    }
    html:not(.dark) .markdown-body blockquote {
      color: #475569 !important;
      border-left-color: #0284c7 !important;
      background-color: #f1f5f9 !important;
      padding: 0.5rem 1rem !important;
      border-radius: 0 0.5rem 0.5rem 0;
    }
    html:not(.dark) .markdown-body img {
      border-color: #cbd5e1 !important;
      box-shadow: 0 10px 25px rgba(15, 23, 42, 0.12) !important;
    }
    html:not(.dark) .markdown-body img + br + em,
    html:not(.dark) .markdown-body p:has(> img) + p > em:only-child {
      color: #475569 !important;
    }
    html:not(.dark) .mermaid-card {
      border-color: #cbd5e1 !important;
      box-shadow: 0 10px 25px rgba(15, 23, 42, 0.1) !important;
    }
    html:not(.dark) .mermaid-card-header {
      background: #f1f5f9 !important;
      border-bottom-color: #cbd5e1 !important;
    }
    html:not(.dark) .mermaid-card-header span {
      color: #0f172a !important;
    }
    html:not(.dark) ::-webkit-scrollbar-track { background: #f1f5f9; }
    html:not(.dark) ::-webkit-scrollbar-thumb { background: #cbd5e1; }
    html:not(.dark) ::-webkit-scrollbar-thumb:hover { background: #94a3b8; }

    /* Project Screenshots inside Markdown */
    .markdown-body img {
      display: block;
      margin: 1.25rem auto 0.5rem auto;
      max-width: 100%;
      border-radius: 0.75rem;
      border: 1px solid #1e293b;
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
      cursor: zoom-in;
      transition: transform 0.2s ease, border-color 0.2s ease;
    }
    .markdown-body img:hover {
      border-color: #38bdf8;
    }
    .markdown-body img + br + em,
    .markdown-body p:has(> img) + p > em:only-child {
      display: block;
      text-align: center;
      color: #94a3b8;
      font-size: 0.85rem;
      margin-bottom: 1.25rem;
    }

    /* Clean PDF / Print styling */
    @media print {
      header, aside, #doc-toolbar, #zoom-modal, #img-modal { display: none !important; }
      html, body, #app-shell, main { height: auto !important; background: #ffffff !important; color: #0f172a !important; overflow: visible !important; padding: 0 !important; }
      .markdown-body { color: #0f172a !important; max-width: 100% !important; }
      .markdown-body h1, .markdown-body h2, .markdown-body h3, .markdown-body h4 { color: #1b365d !important; border-color: #cbd5e1 !important; }
      .markdown-body table th { background: #1b365d !important; color: #ffffff !important; }
      .markdown-body table td { color: #0f172a !important; border-color: #cbd5e1 !important; }
      .markdown-body img { box-shadow: none !important; border: 1px solid #cbd5e1 !important; page-break-inside: avoid; }
      .mermaid-card { page-break-inside: avoid; border: 1px solid #cbd5e1 !important; }
      .mermaid-overlay, .mermaid-card-header > div { display: none !important; }
    }
  </style>
</head>
<body class="bg-[#080c16] text-slate-200 h-screen overflow-hidden flex flex-col font-sans selection:bg-blue-600 selection:text-white">

  <!-- Topbar -->
  <header class="h-16 shrink-0 border-b border-slate-800/80 bg-[#0c1222]/90 backdrop-blur-md z-40 flex items-center justify-between px-6">
    <div class="flex items-center gap-3">
      <div class="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-cyan-400 flex items-center justify-center font-black text-white text-base shadow-lg shadow-blue-500/25">
        odg
      </div>
      <div>
        <div class="flex items-center gap-2">
          <h1 class="font-bold text-sm tracking-tight text-white">Open Docs Gen</h1>
          <span class="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">Pro Studio</span>
        </div>
        <p class="text-[11px] text-slate-400 font-medium">Architecture Intelligence & Living Documentation</p>
      </div>
    </div>

    <div id="topbar-tip" class="hidden md:flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300">
      <span class="text-cyan-400 font-bold">✨ Tip:</span> Haz clic en cualquier diagrama para abrirlo en Fullscreen con Pan & Zoom
    </div>

    <div class="flex items-center gap-3">
      <div id="coverage-badge" class="px-3.5 py-1.5 rounded-full bg-blue-950/70 border border-blue-700/50 text-blue-300 text-xs font-semibold flex items-center gap-2 shadow-sm">
        <span class="w-2.5 h-2.5 rounded-full bg-blue-400 animate-pulse"></span>
        <span id="coverage-text">Calculando...</span>
      </div>

      <!-- Universal Download Dropdown -->
      <div class="relative" id="download-menu-wrapper">
        <button id="download-menu-btn" onclick="toggleDownloadMenu()" disabled class="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-md shadow-blue-900/40 transition flex items-center gap-1.5">
          <span>⬇️</span>
          <span>Descargar</span>
          <span class="text-[10px] opacity-80">▾</span>
        </button>
        <div id="download-dropdown" class="hidden absolute right-0 mt-2 w-60 rounded-xl bg-[#0f172a] border border-slate-700/80 shadow-2xl py-1.5 z-50">
          <div class="px-3 py-1.5 border-b border-slate-800">
            <p class="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Documento actual</p>
            <p id="download-doc-label" class="text-xs text-cyan-300 font-semibold truncate mt-0.5">—</p>
          </div>
          <button onclick="downloadCurrentDoc('docx')" class="w-full text-left px-3.5 py-2.5 hover:bg-slate-800/90 text-xs text-slate-200 flex items-center gap-2.5 transition">
            <span>📘</span>
            <div>
              <div class="font-semibold text-white">Descargar Word (.docx)</div>
              <div class="text-[10px] text-slate-400">Formato profesional con imágenes</div>
            </div>
          </button>
          <button onclick="downloadCurrentDoc('md')" class="w-full text-left px-3.5 py-2.5 hover:bg-slate-800/90 text-xs text-slate-200 flex items-center gap-2.5 transition">
            <span>📝</span>
            <div>
              <div class="font-semibold text-white">Descargar Markdown (.md)</div>
              <div class="text-[10px] text-slate-400">Archivo fuente editable</div>
            </div>
          </button>
          <button onclick="downloadCurrentDoc('pdf')" class="w-full text-left px-3.5 py-2.5 hover:bg-slate-800/90 text-xs text-slate-200 flex items-center gap-2.5 transition">
            <span>🖨️</span>
            <div>
              <div class="font-semibold text-white">Guardar como PDF / Imprimir</div>
              <div class="text-[10px] text-slate-400">Incluye diagramas Mermaid e imágenes</div>
            </div>
          </button>
        </div>
      </div>

      <button id="theme-toggle-btn" onclick="toggleTheme()" class="px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-medium border border-slate-700/80 transition flex items-center gap-1.5">
        <span id="theme-toggle-icon">☀️</span>
        <span id="theme-toggle-label">Claro</span>
      </button>
    </div>
  </header>

  <!-- Main App Layout -->
  <div id="app-shell" class="flex flex-1 min-h-0 overflow-hidden">
    
    <!-- Left Navigation Sidebar -->
    <aside class="w-80 shrink-0 h-full border-r border-slate-800/80 bg-[#0a0f1d] p-5 flex flex-col gap-6 overflow-y-auto overscroll-contain">
      
      <!-- Metrics Card -->
      <div id="metrics-card" class="p-4 rounded-xl bg-gradient-to-b from-slate-900/90 to-slate-950/90 border border-slate-800 shadow-sm">
        <div class="flex items-center justify-between mb-3">
          <span class="text-xs uppercase font-bold text-slate-400 tracking-wider">Estado del Sistema</span>
          <span class="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-semibold border border-emerald-500/20">Online</span>
        </div>
        <div id="summary-info" class="space-y-2 text-xs">
          Cargando métricas...
        </div>
      </div>

      <!-- Module & Document Navigation -->
      <div class="flex-1">
        <div class="flex items-center justify-between mb-2">
          <h2 class="text-xs uppercase font-bold text-slate-400 tracking-wider">Módulos & Documentos</h2>
          <span id="doc-count" class="text-[11px] font-mono text-slate-500">0 docs</span>
        </div>
        <ul id="docs-list" class="space-y-1.5 text-sm font-medium">
          <li class="text-slate-500 text-xs py-2">Explorando .odg/human...</li>
        </ul>
      </div>

      <div class="pt-4 border-t border-slate-800/80 text-xs text-slate-500 flex flex-col gap-1.5 font-mono">
        <div class="flex items-center gap-1.5 text-slate-400">
          <span class="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
          <span>CLI: /odg-craft &lt;module&gt;</span>
        </div>
        <div class="text-[11px] text-slate-500">Click en diagrama para Fullscreen</div>
      </div>
    </aside>

    <!-- Center Canvas -->
    <main id="doc-scroll-pane" class="flex-1 min-w-0 h-full overflow-y-auto overscroll-contain px-10 py-10 bg-[#080c16]">
      <div class="max-w-4xl mx-auto">
        <div id="doc-toolbar" class="hidden mb-6 px-4 py-2.5 rounded-xl bg-slate-900/70 border border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-cyan-400 text-sm">📄</span>
            <span id="active-doc-path" class="text-xs font-mono text-slate-300 truncate"></span>
          </div>
          <div class="flex items-center gap-2">
            <button onclick="downloadCurrentDoc('docx')" class="primary-dl-btn px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 text-blue-300 hover:text-white text-xs font-semibold border border-blue-500/40 transition flex items-center gap-1.5">
              <span>⬇️</span> Descargar Word (.docx)
            </button>
            <button onclick="downloadCurrentDoc('md')" class="secondary-dl-btn px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-medium border border-slate-700/80 transition">
              .md
            </button>
            <button onclick="downloadCurrentDoc('pdf')" class="secondary-dl-btn px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-medium border border-slate-700/80 transition">
              PDF
            </button>
          </div>
        </div>
        <div id="loading" class="text-center py-28 text-slate-400 text-base font-medium">
          <div class="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          Cargando arquitectura...
        </div>
        <article id="doc-content" class="markdown-body hidden"></article>
      </div>
    </main>
  </div>

  <!-- Fullscreen Image Lightbox Modal -->
  <div id="img-modal" onclick="closeImageModal()" class="fixed inset-0 z-50 bg-[#080c16]/95 backdrop-blur-xl hidden items-center justify-center p-6">
    <div class="max-w-6xl w-full flex flex-col items-center gap-3" onclick="event.stopPropagation()">
      <div class="w-full flex items-center justify-between">
        <span id="img-modal-caption" class="text-sm font-semibold text-slate-200 truncate pr-4"></span>
        <button onclick="closeImageModal()" class="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition">
          ✕ Cerrar (Esc)
        </button>
      </div>
      <img id="img-modal-src" src="" alt="" class="max-h-[82vh] max-w-full rounded-xl border border-slate-700 shadow-2xl object-contain bg-[#090e1a]" />
    </div>
  </div>

  <!-- Fullscreen Diagram Zoom Modal -->
  <div id="zoom-modal" class="fixed inset-0 z-50 bg-[#080c16]/98 backdrop-blur-2xl hidden flex-col p-6">
    <div class="flex items-center justify-between pb-4 border-b border-slate-800">
      <div class="flex items-center gap-3">
        <span class="w-3 h-3 rounded-full bg-cyan-400 animate-pulse"></span>
        <h3 id="modal-title" class="font-bold text-base text-white tracking-wide">Visor Interactivo en Pantalla Completa</h3>
        <span class="text-xs text-slate-400 border border-slate-800 rounded-md px-2.5 py-0.5 ml-2 font-mono">Rueda para zoom &bull; Arrastra para mover</span>
      </div>
      <div class="flex items-center gap-2">
        <button onclick="modalZoomIn()" class="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition">
          🔍+ Acercar
        </button>
        <button onclick="modalZoomOut()" class="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition">
          🔍- Alejar
        </button>
        <button onclick="modalResetZoom()" class="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition">
          ↺ Centrar
        </button>
        <button onclick="closeModal()" class="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition ml-2 shadow-lg shadow-rose-600/30">
          ✕ Cerrar (Esc)
        </button>
      </div>
    </div>
    <div id="modal-viewport-box" class="flex-1 w-full h-full overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing p-6 mt-4">
      <div id="modal-body" class="w-full h-full flex items-center justify-center">
        <!-- High contrast SVG with guaranteed blue lines -->
      </div>
    </div>
  </div>

  <script>
    let modalPanZoom = null;
    let currentDocPath = null;
    let currentDocName = null;

    async function init() {
      initTheme();
      await loadManifest();
      await loadDocsList();
    }

    async function loadManifest() {
      try {
        const res = await fetch('/api/manifest');
        const data = await res.json();
        const cov = data.summary?.coverage?.total ?? data.coverage?.totalPct ?? 0;
        document.getElementById('coverage-text').innerText = cov + '% Cobertura';

        const modulesCount = data.summary?.totalModules ?? data.modules?.length ?? 0;
        const documentedCount = data.summary?.documentedModules ?? 0;
        const pendingCount = Math.max(0, modulesCount - documentedCount);

        document.getElementById('summary-info').innerHTML = \`
          <div class="flex justify-between items-center py-1 border-b border-slate-800/80 text-slate-300">
            <span>Módulos Totales:</span>
            <span class="font-bold text-white text-sm">\${modulesCount}</span>
          </div>
          <div class="flex justify-between items-center py-1 border-b border-slate-800/80 text-slate-300">
            <span>Documentados:</span>
            <span class="font-bold text-emerald-400 text-sm">\${documentedCount}</span>
          </div>
          <div class="flex justify-between items-center py-1 text-slate-300">
            <span>Pendientes:</span>
            <span class="font-bold text-amber-400 text-sm">\${pendingCount}</span>
          </div>
        \`;
      } catch (e) {
        console.error(e);
      }
    }

    async function loadDocsList() {
      try {
        const res = await fetch('/api/docs');
        const docs = await res.json();
        const listEl = document.getElementById('docs-list');
        document.getElementById('doc-count').innerText = docs.length + ' docs';

        if (!docs.length) {
          listEl.innerHTML = '<li class="text-amber-400/80 text-xs py-2">No hay documentos generados.</li>';
          document.getElementById('loading').innerHTML = '⚠️ No hay documentos en <code>.odg/human/</code>.<br>Ejecuta <code>odg craft &lt;module&gt;</code> para documentar.';
          return;
        }

        listEl.innerHTML = '';
        const groups = {};
        docs.forEach(d => {
          const cat = d.category || 'general';
          if (!groups[cat]) groups[cat] = [];
          groups[cat].push(d);
        });

        const categoryLabels = {
          '01-overview': '📘 Visión General (SOW)',
          '02-requirements': '📋 Requerimientos (SRS)',
          '03-domains': '🏛️ Módulos de Dominio',
          '04-api': '🔌 Catálogo de APIs',
          '05-data': '🗄️ Diccionario de Datos',
          '06-ops': '⚙️ Runbook Operacional',
          '07-adrs': '⚖️ ADRs de Arquitectura',
          '08-quality': '📊 Calidad & Deuda Técnica',
          '09-security': '🛡️ Matriz de Seguridad',
          '10-entregables': '📦 Entregables',
          '11-manuals': '📚 Manuales'
        };

        let firstBtn = null;
        let firstDocPath = null;

        Object.keys(groups).sort().forEach(cat => {
          const header = document.createElement('div');
          header.className = 'text-[10px] uppercase font-bold text-slate-400 tracking-wider pt-3 pb-1 px-1 flex items-center justify-between border-t border-slate-800/60 first:border-t-0 first:pt-0';
          header.innerHTML = \`<span>\${categoryLabels[cat] || cat}</span><span class="text-[9px] font-mono text-slate-500">\${groups[cat].length}</span>\`;
          listEl.appendChild(header);

          groups[cat].forEach(d => {
            const li = document.createElement('li');
            const btn = document.createElement('button');
            btn.className = 'w-full text-left px-3 py-2 rounded-xl text-slate-300 hover:bg-slate-800/80 hover:text-white transition flex items-center justify-between text-xs tracking-tight';
            btn.innerHTML = \`
              <span class="flex items-center gap-2 truncate">
                <span class="text-cyan-400 text-xs">📄</span>
                <span class="truncate font-semibold">\${d.name}</span>
              </span>
            \`;
            btn.onclick = () => selectDoc(d.path, btn);
            li.appendChild(btn);
            listEl.appendChild(li);

            if (!firstBtn) {
              firstBtn = btn;
              firstDocPath = d.path;
            }
          });
        });

        if (firstBtn && firstDocPath) {
          selectDoc(firstDocPath, firstBtn);
        }
      } catch (e) {
        console.error(e);
      }
    }

    async function selectDoc(docPath, btnEl) {
      document.querySelectorAll('#docs-list button').forEach(b => {
        b.classList.remove('active-doc-btn', 'bg-blue-600/20', 'text-blue-300', 'font-bold', 'border', 'border-blue-500/40', 'shadow-sm');
      });
      if (btnEl) {
        btnEl.classList.add('active-doc-btn', 'bg-blue-600/20', 'text-blue-300', 'font-bold', 'border', 'border-blue-500/40', 'shadow-sm');
      }

      const loadingEl = document.getElementById('loading');
      const contentEl = document.getElementById('doc-content');
      const toolbarEl = document.getElementById('doc-toolbar');
      loadingEl.classList.remove('hidden');
      contentEl.classList.add('hidden');

      currentDocPath = docPath;
      currentDocName = docPath.split(/[\\\\/]/).pop().replace(/\\.md$/, '');
      const dlBtn = document.getElementById('download-menu-btn');
      const dlLabel = document.getElementById('download-doc-label');
      const pathLabel = document.getElementById('active-doc-path');
      if (dlBtn) dlBtn.disabled = false;
      if (dlLabel) dlLabel.innerText = currentDocName;
      if (pathLabel) pathLabel.innerText = docPath.replace(/\\\\/g, '/');
      if (toolbarEl) toolbarEl.classList.remove('hidden');

      try {
        const res = await fetch('/api/doc/' + encodeURIComponent(docPath));
        const rawMarkdown = await res.text();

        let diagramCounter = 0;
        const renderer = new marked.Renderer();
        const defaultCode = renderer.code.bind(renderer);

        renderer.code = function({ text, lang }) {
          if (lang === 'mermaid') {
            diagramCounter++;
            const diagId = 'mermaid-diag-' + diagramCounter;
            return \`
              <div class="mermaid-card" onclick="openModalDiagram('\${diagId}')" title="Haz clic para ver en pantalla completa interactiva">
                <div class="mermaid-card-header">
                  <span class="text-xs font-bold text-slate-300 flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full bg-cyan-400"></span> Diagrama \${diagramCounter}
                  </span>
                  <div class="flex items-center gap-2 text-xs font-medium text-cyan-400 bg-cyan-950/40 border border-cyan-800/40 px-2.5 py-1 rounded-lg">
                    <span>⛶ Clic para Pantalla Completa</span>
                  </div>
                </div>
                <div class="mermaid-card-body" id="body-\${diagId}">
                  <pre class="mermaid" id="\${diagId}">\${text}</pre>
                </div>
                <div class="mermaid-overlay">
                  <div class="px-4 py-2 rounded-xl bg-blue-600/90 text-white font-bold text-sm shadow-xl flex items-center gap-2 border border-blue-400/30">
                    <span>⛶</span> Abrir en Fullscreen Interactivo
                  </div>
                </div>
              </div>
            \`;
          }
          return defaultCode({ text, lang });
        };

        marked.setOptions({ renderer });
        contentEl.innerHTML = marked.parse(rawMarkdown);

        loadingEl.classList.add('hidden');
        contentEl.classList.remove('hidden');

        // Scroll document pane back to top without moving the sidebar
        const scrollPane = document.getElementById('doc-scroll-pane');
        if (scrollPane) scrollPane.scrollTop = 0;

        // Enable click-to-enlarge on project screenshots
        contentEl.querySelectorAll('img').forEach(img => {
          img.addEventListener('click', () => openImageModal(img.src, img.alt));
        });

        // Render Mermaid Diagrams
        if (window.mermaid) {
          await window.mermaid.run({
            nodes: contentEl.querySelectorAll('pre.mermaid')
          });
          // Fix SVG colors immediately after rendering
          applyGuaranteedBlueLines(contentEl);
        }
      } catch (e) {
        loadingEl.innerText = 'Error al cargar el documento: ' + e.message;
      }
    }

    function applyGuaranteedBlueLines(rootElement) {
      if (!rootElement) return;
      const svgs = (rootElement.tagName && rootElement.tagName.toLowerCase() === 'svg')
        ? [rootElement]
        : Array.from(rootElement.querySelectorAll('svg'));

      svgs.forEach(svg => {
        // 1. Inject high priority SVG style node as the last element
        let style = svg.querySelector('style.odg-injected-style');
        if (!style) {
          style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
          style.classList.add('odg-injected-style');
          svg.appendChild(style);
        }
        style.textContent = [
          '.edgePath .path, .flowchart-link, .messageLine0, .messageLine1, .relationshipLine, .er.relationshipLine, .transition, line { stroke: #38bdf8 !important; stroke-width: 2px !important; }',
          '.actor-line, .loopLine { stroke: #60a5fa !important; stroke-width: 1.5px !important; stroke-dasharray: 4, 4 !important; }',
          'marker path, .arrowheadPath { fill: #38bdf8 !important; stroke: #38bdf8 !important; }',
          'text, .messageText, .labelText, .actor text, tspan { fill: #ffffff !important; color: #ffffff !important; paint-order: stroke fill !important; stroke: #090e1a !important; stroke-width: 4.5px !important; stroke-linejoin: round !important; stroke-linecap: round !important; font-family: "Plus Jakarta Sans", sans-serif !important; font-weight: 600 !important; }',
          '.node rect, .node circle, .node polygon, rect.actor, .actor > rect, .er.entityBox { fill: #131b2e !important; stroke: #38bdf8 !important; stroke-width: 2px !important; }',
          '.cluster rect { fill: #0f172a !important; stroke: #38bdf8 !important; stroke-width: 1.5px !important; fill-opacity: 0.8 !important; }',
          '.cluster text, .cluster span { fill: #93c5fd !important; color: #93c5fd !important; font-weight: 700 !important; }',
          '.er circle, [class*="relationship"] circle { fill: #090e1a !important; stroke: #38bdf8 !important; stroke-width: 2px !important; }',
          'rect.labelBox { fill: #131b2e !important; stroke: #60a5fa !important; }',
          '.actor line, .actor circle { stroke: #38bdf8 !important; }'
        ].join('');

        // 2. Specific Lines (never blanket path to avoid breaking shapes)
        const lines = svg.querySelectorAll('.messageLine0, .messageLine1, line.actor-line, .loopLine, .edgePath .path, .flowchart-link, .er.relationshipLine, .relationshipLine, line');
        lines.forEach(el => {
          const isActorLine = el.classList.contains('actor-line') || el.classList.contains('loopLine');
          const color = isActorLine ? '#60a5fa' : '#38bdf8';
          el.setAttribute('stroke', color);
          el.style.setProperty('stroke', color, 'important');
          if (isActorLine) {
            el.setAttribute('stroke-dasharray', '4, 4');
            el.style.setProperty('stroke-dasharray', '4, 4', 'important');
          }
        });

        // 3. Arrow heads & markers
        const markers = svg.querySelectorAll('marker path, .arrowheadPath, marker polygon');
        markers.forEach(m => {
          m.setAttribute('fill', '#38bdf8');
          m.setAttribute('stroke', '#38bdf8');
          m.style.setProperty('fill', '#38bdf8', 'important');
          m.style.setProperty('stroke', '#38bdf8', 'important');
        });

        // 4. Nodes of all shapes (Rectangles, Circles, Polygons, Actors)
        const nodes = svg.querySelectorAll('.node rect, .node circle, .node polygon, rect.actor, .actor > rect, .er.entityBox');
        nodes.forEach(el => {
          el.setAttribute('fill', '#131b2e');
          el.setAttribute('stroke', '#38bdf8');
          el.style.setProperty('fill', '#131b2e', 'important');
          el.style.setProperty('stroke', '#38bdf8', 'important');
          el.style.setProperty('stroke-width', '2px', 'important');
        });

        // 5. Clusters / Subgraphs
        const clusters = svg.querySelectorAll('.cluster rect');
        clusters.forEach(el => {
          el.setAttribute('fill', '#0f172a');
          el.setAttribute('stroke', '#38bdf8');
          el.style.setProperty('fill', '#0f172a', 'important');
          el.style.setProperty('stroke', '#38bdf8', 'important');
          el.style.setProperty('stroke-width', '1.5px', 'important');
          el.style.setProperty('fill-opacity', '0.8', 'important');
        });

        // 6. ERD Cardinality Circles (Hollow circle with dark canvas fill and cyan stroke)
        const erdCircles = svg.querySelectorAll('.er circle, [class*="relationship"] circle');
        erdCircles.forEach(el => {
          el.setAttribute('fill', '#090e1a');
          el.setAttribute('stroke', '#38bdf8');
          el.style.setProperty('fill', '#090e1a', 'important');
          el.style.setProperty('stroke', '#38bdf8', 'important');
          el.style.setProperty('stroke-width', '2px', 'important');
        });

        // 7. Universal Text Visibility: 4.5px halo shield around glyphs
        const texts = svg.querySelectorAll('text, tspan');
        texts.forEach(t => {
          t.setAttribute('fill', '#ffffff');
          t.style.setProperty('fill', '#ffffff', 'important');
          t.style.setProperty('paint-order', 'stroke fill', 'important');
          t.style.setProperty('stroke', '#090e1a', 'important');
          t.style.setProperty('stroke-width', '4.5px', 'important');
          t.style.setProperty('stroke-linejoin', 'round', 'important');
          t.style.setProperty('stroke-linecap', 'round', 'important');
          t.style.setProperty('font-family', '"Plus Jakarta Sans", sans-serif', 'important');
          t.style.setProperty('font-weight', '600', 'important');
        });

        // 8. Edge label pill backgrounds
        const edgeLabels = svg.querySelectorAll('.edgeLabel, .relationshipLabel');
        edgeLabels.forEach(lbl => {
          lbl.style.setProperty('background-color', '#090e1a', 'important');
          lbl.style.setProperty('background', '#090e1a', 'important');
          lbl.style.setProperty('padding', '2px 6px', 'important');
          lbl.style.setProperty('border-radius', '4px', 'important');
        });

        // 9. Re-order DOM: Ensure all text and label groups are rendered ON TOP of all lines, markers, and shapes
        svg.querySelectorAll('.edgeLabels, .edgeLabel, text, .messageText, .labelText').forEach(el => {
          if (el.parentNode && el.parentNode.lastElementChild !== el) {
            el.parentNode.appendChild(el);
          }
        });
      });
    }

    function openModalDiagram(id) {
      const card = document.getElementById('body-' + id);
      const svg = card ? card.querySelector('svg') : null;
      if (!svg) return;

      const modal = document.getElementById('zoom-modal');
      const body = document.getElementById('modal-body');
      body.innerHTML = '';

      const cloneSvg = svg.cloneNode(true);
      // PRESERVE the SVG ID so all of Mermaid's scoped styles continue to apply 100% identically!
      cloneSvg.style.width = '100%';
      cloneSvg.style.height = '100%';
      cloneSvg.style.maxWidth = 'none';
      cloneSvg.style.maxHeight = 'none';

      body.appendChild(cloneSvg);
      modal.classList.add('active');

      if (modalPanZoom) {
        try { modalPanZoom.destroy(); } catch (_) {}
      }

      modalPanZoom = svgPanZoom(cloneSvg, {
        zoomEnabled: true,
        controlIconsEnabled: false,
        fit: true,
        center: true,
        minZoom: 0.1,
        maxZoom: 20,
        zoomScaleSensitivity: 0.25
      });

      // Post-init assurance
      applyGuaranteedBlueLines(cloneSvg);
    }

    function modalZoomIn() {
      if (modalPanZoom) modalPanZoom.zoomIn();
    }

    function modalZoomOut() {
      if (modalPanZoom) modalPanZoom.zoomOut();
    }

    function modalResetZoom() {
      if (modalPanZoom) {
        modalPanZoom.resetZoom();
        modalPanZoom.center();
      }
    }

    function closeModal() {
      const modal = document.getElementById('zoom-modal');
      modal.classList.remove('active');
      if (modalPanZoom) {
        try { modalPanZoom.destroy(); } catch (_) {}
        modalPanZoom = null;
      }
    }

    function toggleDownloadMenu() {
      const dd = document.getElementById('download-dropdown');
      if (dd) dd.classList.toggle('hidden');
    }

    function closeDownloadMenu() {
      const dd = document.getElementById('download-dropdown');
      if (dd) dd.classList.add('hidden');
    }

    async function downloadCurrentDoc(format) {
      closeDownloadMenu();
      if (!currentDocPath) return;

      if (format === 'pdf') {
        window.print();
        return;
      }

      const endpoint = format === 'docx'
        ? '/api/export/docx/' + encodeURIComponent(currentDocPath)
        : '/api/export/md/' + encodeURIComponent(currentDocPath);

      const dlBtn = document.getElementById('download-menu-btn');
      const prevHtml = dlBtn ? dlBtn.innerHTML : '';
      if (dlBtn) {
        dlBtn.disabled = true;
        dlBtn.innerHTML = '<span>⏳</span><span>Generando...</span>';
      }

      try {
        const res = await fetch(endpoint);
        if (!res.ok) {
          throw new Error(await res.text());
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = (currentDocName || 'documento') + (format === 'docx' ? '.docx' : '.md');
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      } catch (err) {
        alert('No se pudo descargar el documento: ' + err.message);
      } finally {
        if (dlBtn) {
          dlBtn.disabled = false;
          dlBtn.innerHTML = prevHtml;
        }
      }
    }

    function openImageModal(src, caption) {
      const modal = document.getElementById('img-modal');
      const imgEl = document.getElementById('img-modal-src');
      const capEl = document.getElementById('img-modal-caption');
      if (!modal || !imgEl) return;
      imgEl.src = src;
      imgEl.alt = caption || '';
      if (capEl) capEl.innerText = caption || 'Captura del sistema';
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }

    function closeImageModal() {
      const modal = document.getElementById('img-modal');
      if (!modal) return;
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }

    function applyTheme(theme) {
      const isDark = theme !== 'light';
      document.documentElement.classList.toggle('dark', isDark);
      const mdCss = document.getElementById('gh-markdown-css');
      if (mdCss) {
        mdCss.href = isDark
          ? 'https://cdnjs.cloudflare.com/ajax/libs/github-markdown-css/5.5.1/github-markdown-dark.min.css'
          : 'https://cdnjs.cloudflare.com/ajax/libs/github-markdown-css/5.5.1/github-markdown-light.min.css';
      }
      const iconEl = document.getElementById('theme-toggle-icon');
      const labelEl = document.getElementById('theme-toggle-label');
      if (iconEl) iconEl.innerText = isDark ? '☀️' : '🌙';
      if (labelEl) labelEl.innerText = isDark ? 'Claro' : 'Oscuro';
      try {
        localStorage.setItem('odg-theme', isDark ? 'dark' : 'light');
      } catch {}
    }

    function initTheme() {
      let saved = 'dark';
      try {
        saved = localStorage.getItem('odg-theme') || 'dark';
      } catch {}
      applyTheme(saved);
    }

    function toggleTheme() {
      const currentlyDark = document.documentElement.classList.contains('dark');
      applyTheme(currentlyDark ? 'light' : 'dark');
    }

    document.addEventListener('click', (e) => {
      const wrapper = document.getElementById('download-menu-wrapper');
      if (wrapper && !wrapper.contains(e.target)) {
        closeDownloadMenu();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal();
        closeImageModal();
        closeDownloadMenu();
      }
    });

    window.onload = init;
  </script>
</body>
</html>
`;
}
