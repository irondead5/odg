export function buildBusinessProcessesTemplate(
  projectName: string = 'Sistema',
  modules: string[] = []
): string {
  const now = new Date();
  const months = [
    'ene', 'feb', 'mar', 'abr', 'may', 'jun',
    'jul', 'ago', 'sep', 'oct', 'nov', 'dic'
  ];
  const day = String(now.getDate()).padStart(2, '0');
  const shortYear = String(now.getFullYear()).slice(-2);
  const dateShort = `${day}/${months[now.getMonth()]}/${shortYear}`;

  const processNames = modules.length > 0 ? modules : ['operacion', 'consulta', 'reportes'];

  const overviewFlow = processNames
    .map((m, idx) => {
      const id = `P${idx + 1}`;
      const label = m.charAt(0).toUpperCase() + m.slice(1);
      return `    Acceso["🔐 Ingreso y Validación de Rol"] --> ${id}["⚙️ Proceso: ${label}"]\n    ${id} --> Cierre["✅ Resultado / Seguimiento"]`;
    })
    .join('\n');

  const processToc = processNames
    .map((m, idx) => {
      const label = m.charAt(0).toUpperCase() + m.slice(1);
      return `   * 4.${idx + 1} Proceso de Negocio: ${label}`;
    })
    .join('\n');

  const processSections = processNames
    .map((m, idx) => {
      const num = idx + 1;
      const label = m.charAt(0).toUpperCase() + m.slice(1);
      return `### 4.${num} Proceso de Negocio: ${label}

* **Objetivo del proceso:** Describir el flujo operativo de punta a punta para **${label}**, incluyendo actores participantes, puntos de decisión y resultados esperados.
* **Actores involucrados:** Usuario Operativo, Supervisor / Enlace, Sistema **${projectName}**.
* **Requerimientos vinculados:** \`[[req:FR-${m.toUpperCase()}-01]]\`

#### 4.${num}.1 Diagrama de Flujo del Proceso
\`\`\`mermaid
flowchart TD
    Start(["🟢 Inicio: Solicitud en ${label}"]) --> Input["👤 Usuario captura o selecciona información"]
    Input --> Validate{"🔍 ¿Datos y permisos válidos?"}
    Validate -- "No" --> ErrorMsg["⚠️ Sistema muestra mensaje de validación"]
    ErrorMsg --> Input
    Validate -- "Sí" --> Process["⚙️ Sistema ejecuta operación de ${label}"]
    Process --> Review{"📋 ¿Requiere revisión o confirmación?"}
    Review -- "Sí" --> Approve["👤 Supervisor valida y confirma"]
    Approve --> Done(["✅ Fin: Registro / resultado disponible"])
    Review -- "No" --> Done
\`\`\`

#### 4.${num}.2 Reglas de Negocio y Excepciones
| Paso | Responsable | Regla de Negocio / Validación | Excepción o Flujo Alterno |
| :--- | :--- | :--- | :--- |
| **1. Inicio** | Usuario | Debe contar con sesión activa y permiso sobre **${label}** | Si carece de rol autorizado, el sistema restringe el acceso |
| **2. Validación** | Sistema | Verifica campos obligatorios, formatos y consistencia | Muestra alerta clara indicando los datos por corregir |
| **3. Ejecución** | Sistema | Persiste cambios o genera la consulta/reporte solicitado | Ante error de comunicación, revierte sin dejar datos parciales |
| **4. Cierre** | Usuario / Supervisor | Confirma el resultado visible en pantalla o exportado | Permite reintentar o cancelar la acción de forma segura |
`;
    })
    .join('\n---\n\n');

  return `# Procesos de Negocio (DP) — ${projectName}

**Sistema:** \`${projectName} Ver. 1.0\`  
**Documento:** \`Diagramas y Especificación de Procesos de Negocio (052_DP)\`  
**Versión de Revisión:** \`1.0\`

---

## Historial de Revisiones

| Fecha | Versión de Revisión | Descripción | Autor |
| :--- | :--- | :--- | :--- |
| ${dateShort} | 1.0 | Creación inicial de los diagramas y flujos de procesos de negocio de ${projectName} | Equipo de Desarrollo |

---

## Tabla de Contenidos

1. Introducción
2. Actores y Roles del Negocio
3. Mapa General de Procesos
4. Detalle de Procesos por Módulo
${processToc}

---

## 1. Introducción
Este documento describe los **procesos de negocio** soportados por **${projectName}** desde una perspectiva funcional y orientada a roles, detallando las actividades principales, los puntos de decisión (*Sí / No*), las reglas de negocio aplicables y los flujos alternos ante excepciones.

---

## 2. Actores y Roles del Negocio

| Rol / Actor | Responsabilidad Principal | Procesos en los que Participa |
| :--- | :--- | :--- |
| **Usuario Operativo** | Inicia solicitudes, consulta información y ejecuta tareas diarias | Operación principal de módulos asignados |
| **Supervisor / Enlace** | Revisa indicadores, valida operaciones y genera reportes | Seguimiento, validaciones y reportes ejecutivos |
| **Administrador** | Gestiona usuarios, permisos, catálogos y configuración general | Administración de accesos y parámetros del sistema |

---

## 3. Mapa General de Procesos

\`\`\`mermaid
flowchart LR
${overviewFlow}
\`\`\`

---

## 4. Detalle de Procesos por Módulo

${processSections}
`;
}
