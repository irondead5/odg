export function buildQaTestPlanTemplate(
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

  const targetModules = modules.length > 0 ? modules : ['general'];

  const modulesToc = targetModules
    .map((m, idx) => {
      const label = m.charAt(0).toUpperCase() + m.slice(1);
      return `   * 4.${idx + 1} Módulo: ${label}`;
    })
    .join('\n');

  const moduleTables = targetModules
    .map((m, idx) => {
      const num = idx + 1;
      const label = m.charAt(0).toUpperCase() + m.slice(1);
      const code = m.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'MOD';
      return `### 4.${num} Módulo: ${label}

| ID | Requerimiento | Escenario de Prueba | Precondiciones y Pasos | Resultado Esperado | Criticidad | Estatus |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: |
| \`TC-${code}-01\` | \`[[req:FR-${code}-01]]\` | Flujo principal exitoso en **${label}** | 1. Iniciar sesión con rol autorizado.<br>2. Abrir **${label}**.<br>3. Ejecutar la operación principal con datos válidos. | La operación se completa sin errores y muestra el resultado o confirmación esperada. | Alta | ⏳ Pendiente |
| \`TC-${code}-02\` | \`[[req:FR-${code}-01]]\` | Validación de campos vacíos o formato inválido | 1. Abrir formulario o filtro en **${label}**.<br>2. Enviar campos obligatorios vacíos o con formato incorrecto. | El sistema impide continuar y muestra mensajes claros indicando qué campos corregir. | Alta | ⏳ Pendiente |
| \`TC-${code}-03\` | \`[[req:FR-${code}-02]]\` | Consulta, filtrado y control de permisos | 1. Aplicar filtros de búsqueda en **${label}**.<br>2. Verificar visibilidad de acciones según el perfil activo. | Solo se muestran registros coincidentes y únicamente las acciones permitidas para el rol. | Media | ⏳ Pendiente |
`;
    })
    .join('\n---\n\n');

  return `# Plan y Guión de Pruebas (QA / GNP) — ${projectName}

**Sistema:** \`${projectName} Ver. 1.0\`  
**Documento:** \`Guión y Matriz de Resultados de Pruebas (021_GNP)\`  
**Versión de Revisión:** \`1.0\`  
**Fecha:** \`${dateShort}\`

---

## Tabla de Contenidos

1. Introducción y Alcance de Pruebas
2. Criterios de Criticidad y Estatus
3. Escenarios de Acceso y Seguridad
4. Matriz de Casos de Prueba por Módulo
${modulesToc}
5. Resumen de Ejecución y Observaciones

---

## 1. Introducción y Alcance de Pruebas
Este documento define el **Guión y Matriz de Pruebas QA** para validar funcionalmente el sistema **${projectName}** antes de su liberación o entrega. Cada caso de prueba (\`TC-*\`) verifica flujos exitosos, validaciones de entrada, reglas de negocio y control de acceso por rol, enlazados a los requerimientos del sistema (\`FR-*\`).

---

## 2. Criterios de Criticidad y Estatus

| Nivel / Estado | Significado |
| :--- | :--- |
| **Alta** | Flujo crítico de negocio, acceso/seguridad o integridad de datos; bloquea liberación si falla |
| **Media** | Funcionalidad secundaria, filtros avanzados o reportes complementarios |
| **Baja** | Detalles menores de presentación, textos o usabilidad no bloqueantes |
| **✅ Aprobado** | El comportamiento real coincide al 100% con el resultado esperado |
| **❌ Rechazado** | El caso falló y requiere corrección antes de re-ejecutar prueba |
| **⚠️ Condicionado** | Funciona parcialmente o requiere observación menor documentada |
| **⏳ Pendiente** | Escenario aún no ejecutado en el ciclo actual |

---

## 3. Escenarios de Acceso y Seguridad

| ID | Módulo | Escenario de Prueba | Condiciones y Pasos | Resultado Esperado | Criticidad | Estatus |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: |
| \`TC-SEC-01\` | Seguridad | Usuario inexistente | 1. Ir a la pantalla de acceso.<br>2. Capturar un usuario no registrado y enviar. | El sistema rechaza el ingreso e informa que las credenciales no son válidas. | Alta | ⏳ Pendiente |
| \`TC-SEC-02\` | Seguridad | Contraseña incorrecta | 1. Capturar un usuario válido con contraseña incorrecta.<br>2. Presionar **Iniciar sesión**. | El sistema niega el acceso sin exponer detalles técnicos sensibles. | Alta | ⏳ Pendiente |
| \`TC-SEC-03\` | Seguridad | Acceso exitoso con credenciales válidas | 1. Capturar usuario y contraseña autorizados.<br>2. Presionar **Iniciar sesión**. | El sistema autentica al usuario y muestra únicamente los módulos de su rol. | Alta | ⏳ Pendiente |
| \`TC-SEC-04\` | Seguridad | Acceso directo a ruta sin permiso | 1. Intentar abrir por URL una ruta administrativa con un perfil básico o sin sesión. | El sistema redirige al inicio de sesión o muestra error de acceso denegado (\`401\`/\`403\`). | Alta | ⏳ Pendiente |

---

## 4. Matriz de Casos de Prueba por Módulo

${moduleTables}
---

## 5. Resumen de Ejecución y Observaciones

| Ciclo / Versión | Fecha de Prueba | Tester / Responsable | Total Casos | Aprobados | Rechazados | Pendientes | Observaciones |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| \`1.0\` | ${dateShort} | Equipo QA | — | 0 | 0 | — | Ciclo inicial preparado por Open Docs Gen |
`;
}
