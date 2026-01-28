# VTEX Component Woowup Form — asylummarketing

Este componente fue desarrollado para **unificar el registro de usuarios en Woowup y Master Data (VTEX)** bajo un mismo formulario totalmente **configurable desde el Site Editor**, con soporte para consentimiento (TyC), validaciones, mensajes dinámicos y campos personalizables.  
Su propósito es brindar una solución reutilizable y documentada para integraciones CRM (Woowup) + VTEX.

---

## 📌 Información del componente

- **Nombre:** `component-wowup-form`
- **Vendor:** `asylummarketing`
- **Versión:** `0.0.1`
- **Componente principal:** `CustomForm`
- **Tipo de comportamiento:** `"form-integrator"`
- **Builder:** `react 3.x`, `store 0.x`, `docs 0.x`

---

## 🧩 Instalación

Para instalar el componente en tu cuenta VTEX:

```bash
vtex install asylummarketing.component-wowup-form
```

---

## 🚀 Uso en bloques

Declaración en `interfaces.json`:

```json
{
  "component-wowup-form": {
    "component": "customForm"
  }
}
```

Ejemplo de inserción en un template:

```json
{
  "store.custom": {
    "blocks": ["component-wowup-form"]
  }
}
```

---

## ⚙️ Props disponibles

| Prop | Tipo | Descripción | Valores permitidos | Default |
|------|------|-------------|--------------------|----------|
| `title` | `string` | Título principal del formulario | - | - |
| `titleColor` | `string` | Color del título (hex o rgba) | - | `#111111` |
| `logo` | `string` | URL del logo opcional | - | - |
| `subtitle` | `string` | Subtítulo o mensaje adicional | - | - |
| `italicSubtitle` | `boolean` | Define si el subtítulo es cursivo | `true` / `false` | `false` |
| `submitButtonText` | `string` | Texto del botón de envío | - | `"Registrarse"` |
| `submitButtonColor` | `string` | Color de fondo del botón | - | `#28a745` |
| `submitButtonTextColor` | `string` | Color del texto del botón | - | `#ffffff` |
| `promoCode` | `string` | Código promocional mostrado en éxito | - | `"F455GF"` |
| `successText` | `string` | Texto de éxito (HTML permitido) | - | `"✅ REGISTRO EXITOSO..."` |
| `successButtonText` | `string` | Texto del botón de éxito | - | - |
| `successButtonUrl` | `string` | URL del CTA tras el éxito | - | `"#"` |
| `termsText` | `string` | Texto HTML de términos y condiciones | - | Link a políticas y TyC |
| `woowupPublicKey` | `string` | Clave pública obligatoria de Woowup | - | **obligatorio** |
| `woowupTags` | `string` | Tags separados por comas para Woowup | - | `"ecommerce,newsletter"` |
| `serviceUidStrategy` | `string` | Generación del `service_uid` en Woowup | `"none"`, `"email"` | `"email"` |
| `termsWoowupId` | `string` | ID del campo de TyC en Woowup | - | `"terms"` |
| `mdEnabled` | `boolean` | Activa el envío a Master Data | `true` / `false` | `true` |
| `mdEntity` | `string` | Entidad destino en MD | - | `"FL"` |
| `mdEmailField` | `string` | Campo de email en MD | - | `"mail"` |
| `termsMDId` | `string` | ID del campo TyC en MD | - | `"terms"` |
| `fields` | `array` | Lista de campos configurables (label, name, idWoowup, idMD, etc.) | - | `[]` |

---

## 🧠 Lógica Interna

- Valida email con expresión regular y verificación de TyC antes del submit.  
- Envía payload a **Woowup** (`https://events.woowup.com/events/users`), construyendo automáticamente:
  - `app`, `email`, `tags`, `custom_attributes`, `consent`, `consent_ts`.  
- Opcionalmente hace **upsert** en **Master Data**:
  - Busca por email (`/api/dataentities/{mdEntity}/search`).
  - Si existe: `PATCH`, si no: `POST`.  
- Implementa sanitización de valores (`gender`, `birthdate`, `tags`, `mailing_enabled`, etc.).  
- Maneja errores diferenciados (Woowup/MD) sin romper el flujo.  
- Usa `useState` para gestión de datos, `axios` para requests y `Spinner` de `vtex.styleguide` para mostrar carga.  
- Si el registro es exitoso, muestra un mensaje configurable con código promocional y botón de acción.

---

## 🎨 CSS Handles

```ts
const CSS_HANDLES = [
  'formContainer',
  'title',
  'logoImage',
  'customText',
  'subtitleText',
  'italicText',
  'formWrapper',
  'formGroup',
  'inputLabel',
  'inputField',
  'textareaField',
  'checkboxContainer',
  'checkboxInput',
  'checkboxLabel',
  'submitButton',
  'errorMessage',
  'successMessageContainer',
  'successMessage',
  'successButton'
]
```

Puedes sobrescribirlos desde tu tema o extenderlos en `formCss.css`.

---

## 🧪 Requisitos y dependencias

```json
{
  "vtex.styleguide": "9.x",
  "vtex.css-handles": "0.x"
}
```

Asegúrate de tener estas dependencias en el `manifest.json` del proyecto.

---

## 📸 Ejemplo visual

![Formulario unificado Woowup + Master Data](https://github.com/user-attachments/assets/example-form-success.png)

---

## 🧑‍💻 Autor

Desarrollado por Rubén Darío Suárez  
📧 [rsuarez@asylummarketing.com](mailto:rsuarez@asylummarketing.com)

---

## 📄 Licencia
