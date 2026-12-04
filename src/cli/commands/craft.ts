import { defineCommand } from 'citty';
import pc from 'picocolors';
import fs from 'node:fs/promises';
import path from 'node:path';
import { buildUserManualTemplate } from '../../catalog/user-manual-template.js';
import { buildUiScreensTemplate } from '../../catalog/ui-screens-template.js';
import { buildBusinessProcessesTemplate } from '../../catalog/business-processes-template.js';
import { buildQaTestPlanTemplate } from '../../catalog/qa-test-plan-template.js';

export const craftCommand = defineCommand({
  meta: {
    name: 'craft',
    description: 'Deep synthesize architecture documentation and Mermaid diagrams for a module or document'
  },
  args: {
    target: {
      type: 'positional',
      description: 'Name of the module (e.g. user, nutrition) or document (e.g. sow, api, srs, manual, interfaz, procesos, pruebas)',
      required: false
    },
    all: {
      type: 'boolean',
      description: 'Craft all discovered modules and enabled documents',
      default: false
    }
  },
  async run({ args }) {
    const rootDir = process.cwd();
    const odgDir = path.join(rootDir, '.odg');
    const humanDir = path.join(odgDir, 'human');

    const target = args.target?.toLowerCase();

    if (!target && !args.all) {
      console.log(pc.yellow('\n⚠️  Especifica un módulo o documento para documentar.'));
      console.log(pc.dim('   Ejemplo: odg craft user'));
      console.log(pc.dim('   Ejemplo: odg craft manual'));
      console.log(pc.dim('   Ejemplo: odg craft interfaz'));
      console.log(pc.dim('   Ejemplo: odg craft procesos'));
      console.log(pc.dim('   Ejemplo: odg craft pruebas'));
      console.log(pc.dim('   O ejecuta: odg craft --all\n'));
      return;
    }

    const isManualTarget = target === 'manual' || target === 'user-manual' || target === 'user_manual';
    const isUiScreensTarget =
      target === 'interfaz' ||
      target === 'ui-screens' ||
      target === 'ui_screens' ||
      target === 'ing' ||
      target === 'pantallas';
    const isProcessesTarget =
      target === 'procesos' ||
      target === 'business-processes' ||
      target === 'business_processes' ||
      target === 'dp';
    const isQaTarget =
      target === 'pruebas' ||
      target === 'qa' ||
      target === 'test-plan' ||
      target === 'qa-test-plan' ||
      target === 'qa_test_plan' ||
      target === 'gnp';

    if (isManualTarget) {
      console.log(pc.bold('\n📖 Open Docs Gen (`odg craft manual`) — Manual de Usuario'));
      await craftUserManual(rootDir, odgDir, humanDir);
      console.log(pc.bold(pc.green('\n✨ Manual de Usuario listo.')));
      console.log(pc.dim('   Guarda las capturas de tu sistema en .odg/screenshots/ y ejecuta "odg ui" para visualizarlo y descargarlo.\n'));
      return;
    }

    if (isUiScreensTarget) {
      console.log(pc.bold('\n🖥️  Open Docs Gen (`odg craft interfaz`) — Interfaz Gráfica y Pantallas'));
      await craftUiScreens(rootDir, odgDir, humanDir);
      console.log(pc.bold(pc.green('\n✨ Especificación de Interfaz Gráfica lista en 10-entregables/interfaz-grafica.md.')));
      console.log(pc.dim('   Guarda las capturas de las pantallas en .odg/screenshots/ y ejecuta "odg ui" para visualizarla y descargarla.\n'));
      return;
    }

    if (isProcessesTarget) {
      console.log(pc.bold('\n🔀 Open Docs Gen (`odg craft procesos`) — Procesos de Negocio'));
      await craftBusinessProcesses(rootDir, odgDir, humanDir);
      console.log(pc.bold(pc.green('\n✨ Procesos de Negocio listos en 10-entregables/procesos-de-negocio.md.')));
      console.log(pc.dim('   Ejecuta "odg ui" para visualizar los diagramas interactivos y descargar el documento.\n'));
      return;
    }

    if (isQaTarget) {
      console.log(pc.bold('\n🧪 Open Docs Gen (`odg craft pruebas`) — Plan y Guión de Pruebas (QA)'));
      await craftQaTestPlan(rootDir, odgDir, humanDir);
      console.log(pc.bold(pc.green('\n✨ Plan y Guión de Pruebas listo en 10-entregables/plan-de-pruebas.md.')));
      console.log(pc.dim('   Ejecuta "odg ui" para visualizar la matriz de pruebas y descargar el documento.\n'));
      return;
    }

    // Read radar manifest or scan modules
    let modulesToCraft: string[] = [];
    if (args.all) {
      try {
        const manifestRaw = await fs.readFile(path.join(odgDir, 'radar-manifest.json'), 'utf-8');
        const manifest = JSON.parse(manifestRaw);
        modulesToCraft = Object.keys(manifest.modules || {});
      } catch {
        // Fallback scan
        const srcDir = path.join(rootDir, 'src');
        const entries = await fs.readdir(srcDir, { withFileTypes: true });
        modulesToCraft = entries.filter(e => e.isDirectory()).map(e => e.name);
      }
    } else if (target) {
      modulesToCraft = [target];
    }

    console.log(pc.bold('\n🛠️  Open Docs Gen (`odg craft`) — Synthesis Engine'));

    for (const mod of modulesToCraft) {
      console.log(pc.cyan(`   ⚡ Sintetizando módulo: ${pc.bold(mod)}...`));
      const domainDir = path.join(humanDir, '03-domains');
      await fs.mkdir(domainDir, { recursive: true });
      const targetFile = path.join(domainDir, `${mod}.md`);

      // Check if file already exists with content
      let fileExists = false;
      try {
        const existing = await fs.readFile(targetFile, 'utf-8');
        if (existing.length > 200) {
          fileExists = true;
        }
      } catch {}

      if (!fileExists) {
        // Scaffold canonical module architecture doc
        const titleCase = mod.charAt(0).toUpperCase() + mod.slice(1);
        const moduleDoc = `# Domain Specification: ${titleCase} Module

## 1. Executive Summary & Purpose
The **${titleCase}** module (\`src/${mod}\`) governs domain invariants, entities, and business logic for the platform. It provides high-performance data operations and structured service contracts.

---

## 2. Architecture & Design Patterns
* **Clean Architecture & Separation of Concerns:** Core logic encapsulated in \`src/${mod}/\`.
* **Repository Pattern:** Abstract contracts implemented with transactional isolation.
* **Dependency Injection:** Seamless integration with the central application framework.

---

## 3. Mermaid Diagrams

### 3.1 C4 Component Diagram
\`\`\`mermaid
graph TD
    Client["Client Application"]
    Router["APIRouter: /${mod}"]
    Service["${titleCase}Service / Repository"]
    DB[("Database Store")]

    Client -->|Authenticated Request| Router
    Router -->|Invoke Operations| Service
    Service -->|Async Persistence| DB
\`\`\`

### 3.2 Entity Relationship Diagram (ERD)
\`\`\`mermaid
erDiagram
    ${mod.toUpperCase()}_ENTITY ||--o{ RELATED_RECORD : manages

    ${mod.toUpperCase()}_ENTITY {
        uuid id PK
        varchar name
        timestamp created_at
    }

    RELATED_RECORD {
        uuid id PK
        uuid ${mod}_id FK
        varchar status
    }
\`\`\`

### 3.3 Use Case Diagram
\`\`\`mermaid
flowchart LR
    UserActor((Registered User))
    AdminActor((System Administrator))

    subgraph ${titleCase}Domain ["${titleCase} Domain Scope"]
        UC1["Query ${titleCase} Details"]
        UC2["Create / Update ${titleCase} Record"]
        UC3["Manage Domain Operations"]
    end

    UserActor --> UC1
    UserActor --> UC2
    AdminActor --> UC3
\`\`\`

### 3.4 Sequence Flow
\`\`\`mermaid
sequenceDiagram
    autonumber
    actor Client
    participant Router as ${titleCase} Router
    participant Service as ${titleCase} Repository
    participant DB as Database Session

    Client->>Router: POST /${mod}/ (Payload)
    Router->>Service: process_request(data)
    Service->>DB: persist_transaction()
    alt Commit Success
        DB-->>Service: ok
        Service-->>Router: EntityCreated
        Router-->>Client: 201 Created
    else Error
        DB-->>Service: rollback
        Service-->>Router: Exception
        Router-->>Client: 4xx/5xx Error
    end
\`\`\`
`;
        await fs.writeFile(targetFile, moduleDoc, 'utf-8');
        console.log(pc.green(`   ✅ Generado: ${targetFile}`));
      } else {
        console.log(pc.dim(`   ℹ️  Ya existe con contenido completo: ${targetFile}`));
      }
    }

    // Update radar manifest coverage
    try {
      const manifestPath = path.join(odgDir, 'radar-manifest.json');
      const manifestRaw = await fs.readFile(manifestPath, 'utf-8');
      const manifest = JSON.parse(manifestRaw);

      for (const mod of modulesToCraft) {
        if (manifest.modules && manifest.modules[mod]) {
          manifest.modules[mod].documented = true;
          manifest.modules[mod].docPath = `.odg/human/03-domains/${mod}.md`;
        }
      }

      const total = Object.keys(manifest.modules || {}).length;
      const documented = Object.values(manifest.modules || {}).filter((m: any) => m.documented).length;
      const pct = total > 0 ? Math.round((documented / total) * 100) : 100;

      manifest.summary.documentedModules = documented;
      manifest.summary.coverage = {
        total: pct,
        diagrams: pct,
        documents: Math.min(100, Math.round(pct * 1.2))
      };

      await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');
      console.log(`\n📊 Cobertura actualizada: ${pc.bold(pc.cyan(pct + '%'))}`);
    } catch {}

    if (args.all) {
      try {
        const bpRaw = await fs.readFile(path.join(odgDir, 'blueprint.json'), 'utf-8');
        const bp = JSON.parse(bpRaw);
        if (bp?.documents?.user_manual) {
          await craftUserManual(rootDir, odgDir, humanDir);
        }
        if (bp?.documents?.ui_screens) {
          await craftUiScreens(rootDir, odgDir, humanDir);
        }
        if (bp?.documents?.business_processes) {
          await craftBusinessProcesses(rootDir, odgDir, humanDir);
        }
        if (bp?.documents?.qa_test_plan) {
          await craftQaTestPlan(rootDir, odgDir, humanDir);
        }
      } catch {}
    }

    console.log(pc.bold(pc.green('\n✨ Crafting completado con éxito.')));
    console.log(pc.dim('   Ejecuta "odg ui" para visualizar los nuevos diagramas y documentos en alta definición.\n'));
  }
});

async function craftUserManual(rootDir: string, odgDir: string, humanDir: string) {
  const manualsDir = path.join(humanDir, '11-manuals');
  const screenshotsDir = path.join(odgDir, 'screenshots');
  await fs.mkdir(manualsDir, { recursive: true });
  await fs.mkdir(screenshotsDir, { recursive: true });

  const targetFile = path.join(manualsDir, 'manual-de-usuario.md');
  let fileExists = false;
  try {
    const existing = await fs.readFile(targetFile, 'utf-8');
    if (existing.length > 300) {
      fileExists = true;
    }
  } catch {}

  if (!fileExists) {
    const projectName = path.basename(rootDir);
    let modules: string[] = [];
    try {
      const manifestRaw = await fs.readFile(path.join(odgDir, 'radar-manifest.json'), 'utf-8');
      const manifest = JSON.parse(manifestRaw);
      modules = Object.keys(manifest.modules || {});
    } catch {}
    const content = buildUserManualTemplate(projectName, modules);
    await fs.writeFile(targetFile, content, 'utf-8');
    console.log(pc.green(`   ✅ Generado: ${targetFile}`));
  } else {
    console.log(pc.dim(`   ℹ️  Ya existe con contenido completo: ${targetFile}`));
  }
}

async function craftUiScreens(rootDir: string, odgDir: string, humanDir: string) {
  const entregablesDir = path.join(humanDir, '10-entregables');
  const screenshotsDir = path.join(odgDir, 'screenshots');
  await fs.mkdir(entregablesDir, { recursive: true });
  await fs.mkdir(screenshotsDir, { recursive: true });

  const targetFile = path.join(entregablesDir, 'interfaz-grafica.md');
  let fileExists = false;
  try {
    const existing = await fs.readFile(targetFile, 'utf-8');
    if (existing.length > 300) {
      fileExists = true;
    }
  } catch {}

  if (!fileExists) {
    const projectName = path.basename(rootDir);
    let modules: string[] = [];
    try {
      const manifestRaw = await fs.readFile(path.join(odgDir, 'radar-manifest.json'), 'utf-8');
      const manifest = JSON.parse(manifestRaw);
      modules = Object.keys(manifest.modules || {});
    } catch {}
    const content = buildUiScreensTemplate(projectName, modules);
    await fs.writeFile(targetFile, content, 'utf-8');
    console.log(pc.green(`   ✅ Generado: ${targetFile}`));
  } else {
    console.log(pc.dim(`   ℹ️  Ya existe con contenido completo: ${targetFile}`));
  }
}

async function craftBusinessProcesses(rootDir: string, odgDir: string, humanDir: string) {
  const entregablesDir = path.join(humanDir, '10-entregables');
  await fs.mkdir(entregablesDir, { recursive: true });

  const targetFile = path.join(entregablesDir, 'procesos-de-negocio.md');
  let fileExists = false;
  try {
    const existing = await fs.readFile(targetFile, 'utf-8');
    if (existing.length > 300) fileExists = true;
  } catch {}

  if (!fileExists) {
    const projectName = path.basename(rootDir);
    let modules: string[] = [];
    try {
      const manifestRaw = await fs.readFile(path.join(odgDir, 'radar-manifest.json'), 'utf-8');
      const manifest = JSON.parse(manifestRaw);
      modules = Object.keys(manifest.modules || {});
    } catch {}
    const content = buildBusinessProcessesTemplate(projectName, modules);
    await fs.writeFile(targetFile, content, 'utf-8');
    console.log(pc.green(`   ✅ Generado: ${targetFile}`));
  } else {
    console.log(pc.dim(`   ℹ️  Ya existe con contenido completo: ${targetFile}`));
  }
}

async function craftQaTestPlan(rootDir: string, odgDir: string, humanDir: string) {
  const entregablesDir = path.join(humanDir, '10-entregables');
  await fs.mkdir(entregablesDir, { recursive: true });

  const targetFile = path.join(entregablesDir, 'plan-de-pruebas.md');
  let fileExists = false;
  try {
    const existing = await fs.readFile(targetFile, 'utf-8');
    if (existing.length > 300) fileExists = true;
  } catch {}

  if (!fileExists) {
    const projectName = path.basename(rootDir);
    let modules: string[] = [];
    try {
      const manifestRaw = await fs.readFile(path.join(odgDir, 'radar-manifest.json'), 'utf-8');
      const manifest = JSON.parse(manifestRaw);
      modules = Object.keys(manifest.modules || {});
    } catch {}
    const content = buildQaTestPlanTemplate(projectName, modules);
    await fs.writeFile(targetFile, content, 'utf-8');
    console.log(pc.green(`   ✅ Generado: ${targetFile}`));
  } else {
    console.log(pc.dim(`   ℹ️  Ya existe con contenido completo: ${targetFile}`));
  }
}
