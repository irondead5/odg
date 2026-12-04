export function buildUserManualTemplate(
  projectName: string = 'Sistema',
  modules: string[] = []
): string {
  const now = new Date();
  const months = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  const dateLabel = `${months[now.getMonth()]} de ${now.getFullYear()}`;

  const moduleToc = modules.length > 0
    ? modules
        .map((m, idx) => {
          const cap = idx + 2;
          const label = m.charAt(0).toUpperCase() + m.slice(1);
          return `* **CAPÍTULO ${cap}: MÓDULO DE ${label.toUpperCase()}**\n  * ${cap}.1 Objetivo\n  * ${cap}.2 Descripción y pantalla principal\n  * ${cap}.3 Procedimientos paso a paso`;
        })
        .join('\n')
    : `* **CAPÍTULO 2: OPERACIÓN DE MÓDULOS PRINCIPALES**\n  * 2.1 Objetivo\n  * 2.2 Descripción\n  * 2.3 Procedimientos paso a paso`;

  const moduleChapters = modules.length > 0
    ? modules
        .map((m, idx) => {
          const cap = idx + 2;
          const label = m.charAt(0).toUpperCase() + m.slice(1);
          return `## CAPÍTULO ${cap}: MÓDULO DE ${label.toUpperCase()}

### ${cap}.1 Objetivo
Describir el propósito funcional del módulo **${label}** y las operaciones disponibles para el usuario final.

### ${cap}.2 Descripción y pantalla principal
Al ingresar al módulo **${label}** desde el menú principal, se muestran las opciones de consulta, filtrado y administración correspondientes, como se observa en la Figura ${cap}.1.

![Figura ${cap}.1. Pantalla principal del módulo ${label}.](/api/screenshot/fig-0${cap}-${m}.png)
*Figura ${cap}.1. Pantalla principal del módulo ${label}.*

### ${cap}.3 Procedimientos paso a paso
1. Seleccione la opción **${label}** en el menú de navegación.
2. Utilice los filtros o botones de acción disponibles para consultar, crear, editar o exportar registros.
3. Verifique la confirmación mostrada por el sistema tras completar la operación.
`;
        })
        .join('\n---\n\n')
    : `## CAPÍTULO 2: OPERACIÓN DE MÓDULOS PRINCIPALES

### 2.1 Objetivo
Describir las operaciones principales disponibles para el usuario final dentro del sistema.

### 2.2 Descripción
Al seleccionar un módulo en el menú lateral, el bloque de contenido principal despliega la pantalla correspondiente junto con sus filtros, tablas y acciones.

![Figura 2.1. Pantalla principal de operación del módulo.](/api/screenshot/fig-02-modulo.png)
*Figura 2.1. Pantalla principal de operación del módulo.*

### 2.3 Procedimientos paso a paso
1. Navegue al módulo deseado desde el menú principal.
2. Complete los campos requeridos o seleccione el registro a consultar.
3. Presione el botón de acción correspondiente y valide el mensaje de confirmación del sistema.
`;

  const contactCap = modules.length > 0 ? modules.length + 2 : 3;

  return `# MANUAL DE USUARIO — ${projectName}

**Sistema:** \`${projectName} Ver. 1.0\`  
**Institución / Organización:** \`[Nombre de la Institución u Organización]\`  
**Fecha:** \`${dateLabel}\`

| ELABORÓ | REVISÓ | APROBÓ |
| :--- | :--- | :--- |
| Equipo de Desarrollo | Enlace Técnico | Dirección Responsable |
| **RESPONSABLE DEL DESARROLLO** | **ENLACE TÉCNICO** | **DIRECCIÓN RESPONSABLE** |

---

## Tabla de Contenidos

* **INTRODUCCIÓN**
* **OBJETIVOS DEL MANUAL**
* **CAPÍTULO 1: GENERALIDADES DEL SISTEMA Y ACCESO**
  * 1.1 Iniciar sesión
    * 1.1.1 Objetivo
    * 1.1.2 Descripción
  * 1.2 Página principal y estructura de la interfaz
    * 1.2.1 Objetivo
    * 1.2.2 Menú de navegación
    * 1.2.3 Bloque de contenido principal
    * 1.2.4 Usuario autenticado
${moduleToc}
* **CAPÍTULO ${contactCap}: INFORMACIÓN DE CONTACTO**

---

## INTRODUCCIÓN
El presente **Manual de Usuario** tiene como finalidad proporcionar una guía clara, visual y paso a paso para el uso del sistema **${projectName}**. En este documento se describen las pantallas, controles, flujos de operación y recomendaciones necesarias para que los usuarios puedan operar cada módulo de forma sencilla y sin errores.

> **Nota sobre capturas reales:** Coloca las capturas del sistema en \`.odg/screenshots/\` (por ejemplo \`fig-01-login.png\`, \`fig-02-inicio.png\`) o ejecuta \`/odg-craft manual\` para capturar y documentar automáticamente cada pantalla del proyecto.

---

## OBJETIVOS DEL MANUAL
* Orientar al usuario final sobre el acceso y la navegación general dentro de **${projectName}**.
* Explicar paso a paso las operaciones principales disponibles por módulo y perfil de usuario.
* Ilustrar cada pantalla clave mediante **capturas reales del sistema** y descripción de sus componentes.
* Facilitar la resolución de dudas frecuentes y proporcionar los datos de contacto de soporte técnico.

---

## CAPÍTULO 1: GENERALIDADES DEL SISTEMA Y ACCESO

### 1.1 Iniciar sesión

#### 1.1.1 Objetivo
Permitir que el usuario registrado ingrese de forma segura al sistema mediante sus credenciales autorizadas.

#### 1.1.2 Descripción
Al acceder a la dirección web del sistema **${projectName}**, se presenta la pantalla de inicio de sesión solicitando usuario y contraseña, como se muestra en la Figura 1.1.

1. Ingrese su **Usuario** o correo institucional.
2. Ingrese su **Contraseña**.
3. Presione el botón **Iniciar sesión**.

![Figura 1.1. Pantalla de inicio de sesión de ${projectName}.](/api/screenshot/fig-01-login.png)
*Figura 1.1. Pantalla de inicio de sesión de ${projectName}.*

### 1.2 Página principal y estructura de la interfaz

#### 1.2.1 Objetivo
Describir los elementos generales de la pantalla principal que permanecen disponibles durante la operación del sistema.

#### 1.2.2 Menú de navegación
Permite desplazarse entre los distintos módulos habilitados según el rol del usuario autenticado.

#### 1.2.3 Bloque de contenido principal
Muestra la vista activa del módulo seleccionado, incluyendo indicadores, filtros, formularios y tablas de resultados.

#### 1.2.4 Usuario autenticado
Muestra en la parte superior el nombre del usuario en sesión, su rol y la opción para cerrar sesión de manera segura.

![Figura 1.2. Pantalla principal y estructura de navegación de ${projectName}.](/api/screenshot/fig-02-inicio.png)
*Figura 1.2. Pantalla principal y estructura de navegación de ${projectName}.*

---

${moduleChapters}
---

## CAPÍTULO ${contactCap}: INFORMACIÓN DE CONTACTO

Para dudas operativas, solicitudes de acceso o reporte de incidencias relacionadas con **${projectName}**, comuníquese con el equipo de soporte:

| Área | Responsable / Canal | Correo / Extensión | Horario de atención |
| :--- | :--- | :--- | :--- |
| **Mesa de Ayuda / Soporte** | Soporte Técnico | \`soporte@organizacion.gob.mx\` | Lunes a Viernes, 09:00 – 18:00 |
| **Desarrollo y Mantenimiento** | Equipo de Desarrollo | \`desarrollo@organizacion.gob.mx\` | Lunes a Viernes, 09:00 – 18:00 |
`;
}
