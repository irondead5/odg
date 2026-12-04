export function buildUiScreensTemplate(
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

  const screenNames = modules.length > 0 ? modules : ['dashboard', 'catalogo', 'detalle'];

  const navNodes = screenNames
    .map((m, idx) => {
      const id = `S${idx + 1}`;
      const label = m.charAt(0).toUpperCase() + m.slice(1);
      return `    Main["🏠 Inicio / Dashboard"] --> ${id}["🖥️ ${label}"]`;
    })
    .join('\n');

  const screensToc = screenNames
    .map((m, idx) => {
      const label = m.charAt(0).toUpperCase() + m.slice(1);
      return `   * 5.${idx + 1} Pantalla: ${label}`;
    })
    .join('\n');

  const screenSections = screenNames
    .map((m, idx) => {
      const num = idx + 1;
      const label = m.charAt(0).toUpperCase() + m.slice(1);
      const figNum = String(num).padStart(2, '0');
      return `### 5.${num} Pantalla: ${label}

* **Ruta / URL:** \`/${m}\`
* **Roles con acceso:** Usuario autenticado / Administrador
* **Requerimientos relacionados:** \`[[req:FR-${m.toUpperCase()}-01]]\`

#### 5.${num}.1 Estado Inicial
Al ingresar a **${label}** desde el menú de navegación, el sistema carga la vista principal con sus indicadores, filtros y registros iniciales.

![Figura 5.${num}.1. Estado inicial de la pantalla ${label}.](/api/screenshot/fig-${figNum}-${m}.png)
*Figura 5.${num}.1. Estado inicial de la pantalla ${label}.*

#### 5.${num}.2 Detalle de elementos de la pantalla
| Elemento | Tipo de Control | Obligatorio | Validaciones / Reglas de Negocio |
| :--- | :--- | :---: | :--- |
| **Buscador / Filtros** | Input / Select | No | Filtra los registros visibles en tiempo real o al confirmar |
| **Tabla / Listado principal** | Grid / Tarjetas | — | Muestra columnas clave con paginación y ordenamiento |
| **Botón de Acción Principal** | Botón primario | — | Ejecuta creación, consulta de detalle o exportación según perfil |
| **Mensajes de validación** | Alerta / Toast | — | Informa éxito de operación o detalla campos faltantes/inválidos |

#### 5.${num}.3 Estado Final y Comportamiento
Tras aplicar filtros, completar un formulario o abrir un modal de detalle, el sistema actualiza el bloque de contenido principal y muestra confirmación visual o el mensaje de error correspondiente sin perder el contexto de navegación.
`;
    })
    .join('\n---\n\n');

  return `# Interfaz Gráfica y Pantallas (UI / ING) — ${projectName}

**Sistema:** \`${projectName} Ver. 1.0\`  
**Documento:** \`Interfaz Gráfica y Pantallas (020_ING / Prototipo)\`  
**Versión de Revisión:** \`1.0\`

---

## Historial de Revisiones

| Fecha | Versión de Revisión | Descripción | Autor |
| :--- | :--- | :--- | :--- |
| ${dateShort} | 1.0 | Creación inicial de la especificación de Interfaz Gráfica y Pantallas de ${projectName} | Equipo de Desarrollo |

---

## Tabla de Contenidos

1. Introducción
2. Estándares de diseño gráfico
3. Mapa de navegación
4. Componentes estándar
   * 4.1 Encabezado
   * 4.2 Menú de navegación
   * 4.3 Pie de página
5. Pantallas
${screensToc}

---

## 1. Introducción
Este documento describe la interfaz gráfica del sistema **${projectName}**, detallando los estándares visuales aplicados, el mapa de navegación general, los componentes gráficos reutilizables y la especificación de cada pantalla (estado inicial, controles, validaciones, reglas de negocio visibles y estado final).

> **Nota sobre capturas reales:** Guarda las capturas de la interfaz en \`.odg/screenshots/\` o ejecuta \`/odg-craft interfaz\` para analizar el frontend real del proyecto e incrustar automáticamente las capturas de cada pantalla.

---

## 2. Estándares de diseño gráfico

| Aspecto Visual | Estándar Aplicado | Uso en el Sistema |
| :--- | :--- | :--- |
| **Paleta principal** | Color institucional primario y acentos de alto contraste | Encabezados, botones primarios, enlaces y estados activos |
| **Tipografía** | Sans-serif moderna legible + monoespaciada para códigos/IDs | Jerarquía clara en títulos (\`H1\`–\`H4\`), tablas y formularios |
| **Estados y alertas** | Verde (éxito), Ámbar (advertencia), Rojo (error), Azul (info) | Validaciones de formularios, notificaciones toast y semáforos |
| **Diseño responsivo** | Rejilla adaptable para escritorio y tablet | Mantener tablas legibles y barra de navegación accesible |

---

## 3. Mapa de navegación

\`\`\`mermaid
flowchart TD
    Login["🔐 Inicio de Sesión"] --> Main["🏠 Inicio / Dashboard"]
${navNodes}
\`\`\`

---

## 4. Componentes estándar

### 4.1 Encabezado
Muestra el título del módulo activo, controles de contexto rápido (como filtros globales o pestañas) y la información del usuario autenticado con acceso a cierre de sesión.

![Figura 4.1. Componente estándar de encabezado.](/api/screenshot/fig-00-topbar.png)
*Figura 4.1. Componente estándar de encabezado.*

### 4.2 Menú de navegación
Barra fija que agrupa el acceso a todos los módulos habilitados según el rol del usuario, resaltando visualmente la sección activa.

![Figura 4.2. Componente estándar de menú de navegación.](/api/screenshot/fig-00-sidebar.png)
*Figura 4.2. Componente estándar de menú de navegación.*

### 4.3 Pie de página
Muestra la versión del sistema, créditos institucionales y enlaces de soporte o políticas aplicables.

![Figura 4.3. Componente estándar de pie de página.](/api/screenshot/fig-00-footer.png)
*Figura 4.3. Componente estándar de pie de página.*

---

## 5. Pantallas

${screenSections}
`;
}
