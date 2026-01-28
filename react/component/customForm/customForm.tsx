import { FC, useState } from "react"
import axios from "axios"
import { Spinner } from "vtex.styleguide"
import styles from "./formCss.css"

type WoowupFieldKey =
  | "email"
  | "document"
  | "telephone"
  | "tags"
  | "birthdate"
  | "gender"
  | "first_name"
  | "last_name"
  | "custom_attributes"

const BIRTHDATE_RGX = /^\d{4}-\d{2}-\d{2}$/

// Offset fijo del timestamp oculto: -300 min = -05:00 (America/Bogota, sin DST)
const UPDATED_IN_OFFSET_MINUTES = -300

interface Field {
  label: string
  type: "text" | "email" | "tel" | "number" | "date" | "textarea"
  name: string
  required?: boolean

  // Woowup
  idWoowup?: WoowupFieldKey
  woowupAttrKey?: string
  sendWoowup?: boolean

  // Master Data
  idMD?: string
  sendMD?: boolean
}

interface FormularioPruebaProps {
  // UI generales
  title?: string
  titleColor?: string
  logo?: string
  logoAlt?: string
  logoWidth?: number
  text?: string
  italicSubtitle?: boolean
  subtitle?: string
  fields?: Field[]

  // Términos (con HTML soportado)
  termsText?: string

  // Código promo + textos de éxito
  promoCode?: string
  successText?: string
  successButtonText?: string
  successButtonColor?: string
  successButtonTextColor?: string
  successButtonUrl?: string

  // Botón submit (texto y colores)
  submitButtonText?: string
  submitButtonColor?: string
  submitButtonTextColor?: string

  // Woowup (globales)
  woowupPublicKey: string
  woowupTags?: string
  serviceUidStrategy?: "none" | "email"
  termsWoowupId?: string

  // Master Data
  mdEnabled?: boolean
  mdEntity?: string
  mdEmailField?: string
  termsMDId?: string

  // Opt-in único de marketing (email + SMS)
  showMarketingOptIn?: boolean
  marketingLabel?: string
  marketingRequired?: boolean

  // ----- Campo oculto de timestamp para Woowup/MD -----
  /** Enviar automáticamente custom_attributes.updated_in a Woowup */
  sendUpdatedIn?: boolean
  /** Key dentro de custom_attributes (por defecto "updated_in") */
  updatedInKey?: string
  /** (Opcional) ID del campo en MD para guardar el mismo timestamp */
  mdUpdatedInId?: string
}

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// ---- Helper: formato YYYY-MM-DDTHH:mm:ss±HH:mm con offset fijo ----
function formatDateWithOffset(date: Date, offsetMinutes: number): string {
  // Tomamos la hora UTC y le aplicamos el offset deseado
  const utcMs = date.getTime()
  const localMs = utcMs + offsetMinutes * 60 * 1000
  const d = new Date(localMs)

  const pad = (n: number) => String(n).padStart(2, "0")
  const year = d.getUTCFullYear()
  const month = pad(d.getUTCMonth() + 1)
  const day = pad(d.getUTCDate())
  const hours = pad(d.getUTCHours())
  const minutes = pad(d.getUTCMinutes())
  const seconds = pad(d.getUTCSeconds())

  const sign = offsetMinutes >= 0 ? "+" : "-"
  const abs = Math.abs(offsetMinutes)
  const offH = pad(Math.floor(abs / 60))
  const offM = pad(abs % 60)

  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${sign}${offH}:${offM}`
}

const CustomForm: FC<FormularioPruebaProps> = ({
  // UI
  title,
  titleColor = "#111111",
  logo,
  logoAlt = "Logo",
  logoWidth = 160,
  text,
  subtitle,
  italicSubtitle,
  fields = [],

  // TyC (con HTML)
  termsText = 'Acepto la <a href="/politica-de-privacidad" target="_blank" rel="noopener noreferrer">política de privacidad</a> y los <a href="/terminos" target="_blank" rel="noopener noreferrer">términos y condiciones</a>',

  // Éxito / promocode
  promoCode = "F455GF",
  successText,
  successButtonText,
  successButtonColor = "#000000",
  successButtonTextColor = "#ffffff",
  successButtonUrl = "#",

  // Botón submit
  submitButtonText = "Registrarse",
  submitButtonColor = "#28a745",
  submitButtonTextColor = "#ffffff",

  // Woowup
  woowupPublicKey,
  woowupTags = "ecommerce,newsletter",
  serviceUidStrategy = "none",
  termsWoowupId = "terms",

  // MD
  mdEnabled = true,
  mdEntity = "FL",
  mdEmailField = "mail",
  termsMDId = "terms",

  // Opt-in único de marketing
  showMarketingOptIn = false,
  marketingLabel = "Acepto recibir comunicaciones de marketing (Email y SMS)",
  marketingRequired = false,


  // Timestamp oculto
  sendUpdatedIn = true,
  updatedInKey = "updated_in",
  mdUpdatedInId,
}) => {
  const [formData, setFormData] = useState<Record<string, string>>({})
  const [terms, setTerms] = useState<boolean>(false)
  const [marketingOptIn, setMarketingOptIn] = useState<boolean>(false)
  const [registroExitoso, setRegistroExitoso] = useState<boolean>(false)
  const [loading, setLoading] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string>("")

  if(registroExitoso) {
     setTimeout(() => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  }, 1000);
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    })
    setErrorMessage("")
  }

  // ---------- Woowup helpers ----------
  const sanitizeForWoowup = (key: WoowupFieldKey, raw: string): string | undefined => {
    const value = (raw ?? "").trim()
    if (!value) return undefined

    switch (key) {
      case "gender": {
        const g = value.toUpperCase()
        return g === "F" || g === "M" ? g : undefined
      }
      case "birthdate":
        return BIRTHDATE_RGX.test(value) ? value : undefined
      case "tags":
        return value
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
          .join(",")
      case "custom_attributes":
        return value
      default:
        return value
    }
  }

  const buildWoowupPayload = () => {
    const payload: any = {
      app: woowupPublicKey,
      tags: sanitizeForWoowup("tags", woowupTags),
      custom_attributes: {},
    }

    // Campos configurables
    fields.forEach((f) => {
      if (!f.sendWoowup || !f.idWoowup) return
      const raw = formData[f.name] || ""
      const sanitized = sanitizeForWoowup(f.idWoowup, raw)
      if (sanitized === undefined) return

      if (f.idWoowup === "email") {
        payload.email = sanitized
      } else if (f.idWoowup === "document") {
        // Envío directo como campo raíz en Woowup
        payload.document = sanitized
      } else if (f.idWoowup === "custom_attributes") {
        const key = (f.woowupAttrKey || "").trim()
        if (key) {
          payload.custom_attributes[key] = sanitized
        }
      } else {
        payload[f.idWoowup] = sanitized
      }
    })

    // Consentimientos
    if (typeof terms !== "undefined" && termsWoowupId) {
      payload[termsWoowupId] = !!terms
    }
    payload.custom_attributes.consent = terms ? "accepted" : "rejected"
    payload.custom_attributes.consent_ts = new Date().toISOString()

    // Opt-in único: controla mailing_enabled y sms_enabled
    if (showMarketingOptIn) {
      const status = marketingOptIn ? "enabled" : "disabled"
      payload.mailing_enabled = status
      payload.sms_enabled = status
    }

    // ----- Timestamp oculto en Woowup (custom_attributes.updated_in) -----
    if (sendUpdatedIn && updatedInKey) {
      const ts = formatDateWithOffset(new Date(), UPDATED_IN_OFFSET_MINUTES)
      payload.custom_attributes[updatedInKey] = ts
    }

    if (serviceUidStrategy === "email" && payload.email) {
      payload.service_uid = payload.email
    }

    return payload
  }

  const buildMDPayload = () => {
    const mdPayload: Record<string, any> = {
      consent: terms ? "accepted" : "rejected",
      consent_ts: new Date().toISOString(),
    }

    fields.forEach((f) => {
      if (!f.sendMD || !f.idMD) return
      const v = (formData[f.name] || "").trim()
      if (!v) return
      mdPayload[f.idMD] = v
    })

    if (termsMDId) {
      mdPayload[termsMDId] = terms
    }

    // (Opcional) espejo del timestamp oculto en MD
    if (sendUpdatedIn && mdUpdatedInId) {
      const ts = formatDateWithOffset(new Date(), UPDATED_IN_OFFSET_MINUTES)
      mdPayload[mdUpdatedInId] = ts
    }

    return mdPayload
  }

  // ---------- MD: upsert ----------
  const searchMdByEmail = async (email: string) => {
    const url = `/api/dataentities/${mdEntity}/search?_where=${mdEmailField}=${encodeURIComponent(
      email
    )}&_fields=id,${mdEmailField}`
    const res = await axios.get(url, {
      headers: {
        "Content-Type": "application/json",
        Accept: "application/vnd.vtex.ds.v10+json",
      },
    })
    return res.data as Array<{ id: string }>
  }

  const createMdDoc = async (body: Record<string, any>) => {
    await axios.post(`/api/dataentities/${mdEntity}/documents`, body, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        Accept: "application/vnd.vtex.ds.v10+json",
      },
    })
  }

  const updateMdDoc = async (id: string, body: Record<string, any>) => {
    await axios.patch(`/api/dataentities/${mdEntity}/documents/${id}`, body, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        Accept: "application/vnd.vtex.ds.v10+json",
      },
    })
  }

  const upsertMasterData = async (email: string, body: Record<string, any>) => {
    const found = await searchMdByEmail(email)
    if (found && found.length > 0) await updateMdDoc(found[0].id, body)
    else await createMdDoc(body)
  }

  // ---------- Submit ----------
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErrorMessage("")

    const emailField = fields.find(
      (f) =>
        (f.sendWoowup && f.idWoowup === "email") ||
        (f.sendMD && f.idMD === mdEmailField)
    )
    const email = emailField ? (formData[emailField.name] || "").trim() : ""

    if (!email || !emailRegex.test(email)) {
      setErrorMessage("⚠️ Ingresa un email válido.")
      return
    }
    if (!terms) {
      setErrorMessage("⚠️ Debes aceptar los términos y condiciones.")
      return
    }
    if (showMarketingOptIn && marketingRequired && !marketingOptIn) {
      setErrorMessage("⚠️ Debes aceptar el consentimiento de marketing.")
      return
    }
    if (!woowupPublicKey) {
      setErrorMessage("⚠️ Falta la clave pública de Woowup.")
      return
    }

    setLoading(true)
    try {
      // Woowup
      const woowupPayload = buildWoowupPayload()
      await axios.post("https://events.woowup.com/events/users", woowupPayload, {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-cache",
        },
      })

      // Master Data (opcional)
      if (mdEnabled) {
        try {
          const mdPayload = buildMDPayload()
          await upsertMasterData(email, mdPayload)
        } catch (mdErr) {
          const anyMD = mdErr as any
          console.error("Master Data error:", anyMD?.response?.data || anyMD?.message || anyMD)
        }
      }

      setRegistroExitoso(true)
      setFormData({})
      setTerms(false)
      setMarketingOptIn(false)

    } catch (err) {
      const anyErr = err as any
      console.error("Error Woowup:", anyErr?.response?.data || anyErr?.message)
      setErrorMessage("❌ No pudimos completar el registro. Intenta de nuevo.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={styles.formContainer}>
      {/* Título configurable */}
      {title && (
        <h2 className={styles.title} style={{ color: titleColor }}>
          {title}
        </h2>
      )}

      {/* Logo configurable */}
      {logo && (
        <img
          src={logo}
          alt={logoAlt}
          width={logoWidth}
          className={styles.logoImage}
        />
      )}

      {text && <p className={styles.customText}>{text}</p>}

      {subtitle && (
        <p className={`${styles.subtitleText} ${italicSubtitle ? styles.italicText : ""}`}>
          {subtitle}
        </p>
      )}

      {registroExitoso ? (
        <div className={styles.successMessageContainer}>
          <p className={styles.successMessage}>
            <span
              dangerouslySetInnerHTML={{
                __html:
                  successText ||
                  "✅ REGISTRO EXITOSO. ESTE ES TU CÓDIGO PARA PRIMERA COMPRA:",
              }}
            />
            <strong style={{ marginLeft: 6 }}>{promoCode}</strong>
          </p>

          {successButtonText && (
            <a
              href={successButtonUrl}
              rel="noopener noreferrer"
              className={styles.successButton}
              style={{ backgroundColor: successButtonColor, color: successButtonTextColor }}
            >
              {successButtonText}
            </a>
          )}
        </div>
      ) : (
        <form className={styles.formWrapper} onSubmit={handleSubmit}>
          {fields.map((field) => (
            <div key={field.name} className={styles.formGroup}>
              <h3 className={styles.inputLabel}>
                {field.label}
                {field.required && <span style={{ color: "red" }}>*</span>}
              </h3>

              {field.type === "textarea" ? (
                <textarea
                  name={field.name}
                  required={field.required}
                  value={formData[field.name] || ""}
                  onChange={handleChange}
                  className={`${styles.inputField} ${styles.textareaField}`}
                  disabled={loading}
                />
              ) : (
                <input
                  type={field.type}
                  name={field.name}
                  required={field.required}
                  value={formData[field.name] || ""}
                  onChange={handleChange}
                  className={styles.inputField}
                  disabled={loading}
                />
              )}
            </div>
          ))}

          {/* Términos con HTML */}
          <div className={styles.checkboxContainer}>
            <input
              type="checkbox"
              required
              checked={terms}
              onChange={(e) => setTerms(e.target.checked)}
              className={styles.checkboxInput}
              disabled={loading}
            />
            <label className={styles.checkboxLabel}>
              <span dangerouslySetInnerHTML={{ __html: termsText }} />
            </label>
          </div>

          {/* Opt-in único de marketing (Email + SMS) */}
          {showMarketingOptIn && (
            <div className={styles.checkboxContainer}>
              <input
                type="checkbox"
                checked={marketingOptIn}
                onChange={(e) => setMarketingOptIn(e.target.checked)}
                className={styles.checkboxInput}
                disabled={loading}
                required={marketingRequired}
              />
              <label className={styles.checkboxLabel}>{marketingLabel}</label>
            </div>
          )}

          {errorMessage && (
            <p className={styles.errorMessage} style={{ color: "red" }}>
              {errorMessage}
            </p>
          )}

          <div className={styles.containerButton}>
            <button
              type="submit"
              className={styles.submitButton}
              disabled={loading}
              style={{ backgroundColor: submitButtonColor, color: submitButtonTextColor }}
            >
              {loading ? <Spinner color="white" size={20} /> : submitButtonText}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

  /* ---------- Site Editor schema ---------- */
  ; (CustomForm as any).schema = {
    title: "Formulario Custom Unificado (Woowup + MD)",
    type: "object",
    properties: {
      // UI
      title: { title: "Título", type: "string" },
      titleColor: {
        title: "Color del título",
        type: "string",
        widget: { "ui:widget": "color" },
        default: "#111111",
      },
      logo: {
        title: "Logo (URL)",
        type: "string",
        widget: { "ui:widget": "image-uploader" },
      },
      logoAlt: { title: "Alt del logo", type: "string", default: "Logo" },
      logoWidth: { title: "Ancho del logo (px)", type: "number", default: 160 },
      text: { title: "Texto superior", type: "string" },
      subtitle: { title: "Subtítulo", type: "string" },
      italicSubtitle: { title: "Subtítulo en cursiva", type: "boolean", default: false },

      // Botón submit
      submitButtonText: { title: "Texto del botón de registro", type: "string", default: "Registrarse" },
      submitButtonColor: {
        title: "Color de fondo del botón de registro",
        type: "string",
        widget: { "ui:widget": "color" },
        default: "#28a745",
      },
      submitButtonTextColor: {
        title: "Color del texto del botón de registro",
        type: "string",
        widget: { "ui:widget": "color" },
        default: "#ffffff",
      },

      // Éxito / promo
      promoCode: { title: "Código de promoción", type: "string", default: "F455GF" },
      successText: {
        title: "Texto de éxito (HTML permitido)",
        type: "string",
        widget: { "ui:widget": "textarea" },
      },
      successButtonText: { title: "Texto del botón de éxito", type: "string" },
      successButtonColor: {
        title: "Color de fondo del botón de éxito",
        type: "string",
        widget: { "ui:widget": "color" },
        default: "#000000",
      },
      successButtonTextColor: {
        title: "Color del texto del botón de éxito",
        type: "string",
        widget: { "ui:widget": "color" },
        default: "#ffffff",
      },
      successButtonUrl: { title: "Link del botón de éxito", type: "string", default: "#" },

      // Términos (HTML)
      termsText: {
        title: "Términos y condiciones (HTML permitido)",
        type: "string",
        default:
          'Acepto la <a href="/politica-de-privacidad" target="_blank" rel="noopener noreferrer">política de privacidad</a> y los <a href="/terminos" target="_blank" rel="noopener noreferrer">términos y condiciones</a>',
        widget: { "ui:widget": "textarea" },
      },

      // Woowup
      woowupPublicKey: { title: "Woowup - Clave pública (obligatoria)", type: "string" },
      woowupTags: {
        title: "Woowup - Tags (coma-separados)",
        type: "string",
        default: "ecommerce,newsletter",
      },
      serviceUidStrategy: {
        title: "Woowup - service_uid",
        type: "string",
        enum: ["none", "email"],
        default: "email",
      },
      termsWoowupId: { title: "ID del campo de términos en Woowup", type: "string", default: "terms" },

      // Master Data
      mdEnabled: { title: "¿Guardar también en Master Data?", type: "boolean", default: true },
      mdEntity: { title: "Entidad Master Data (acronym)", type: "string", default: "FL" },
      mdEmailField: { title: "Campo de email en Master Data", type: "string", default: "mail" },
      termsMDId: { title: "ID del campo de términos en Master Data", type: "string", default: "terms" },

      // Opt-in único de marketing (Email + SMS)
      showMarketingOptIn: {
        title: "Mostrar opt-in de marketing (Email + SMS)",
        type: "boolean",
        default: false,
      },
      marketingLabel: {
        title: "Etiqueta opt-in marketing",
        type: "string",
        default: "Acepto recibir comunicaciones de marketing (Email y SMS)",
      },
      marketingRequired: {
        title: "¿Hacer obligatorio el opt-in de marketing?",
        type: "boolean",
        default: false,
      },

      // ---- Controles del timestamp oculto ----
      sendUpdatedIn: {
        title: "Enviar timestamp oculto",
        type: "boolean",
        default: true,
      },
      updatedInKey: {
        title: "Key en custom_attributes (ej: updated_in)",
        type: "string",
        default: "updated_in",
      },
      mdUpdatedInId: {
        title: "ID en Master Data para espejo (opcional)",
        type: "string",
      },

      // Campos del form
      fields: {
        title: "Campos del formulario",
        type: "array",
        items: {
          type: "object",
          properties: {
            label: { title: "Etiqueta del campo", type: "string" },
            type: {
              title: "Tipo de campo",
              type: "string",
              enum: ["text", "email", "tel", "number", "date", "textarea"],
              default: "text",
            },
            name: { title: "Nombre local (name)", type: "string" },

            // Woowup (sin mailing_enabled ni sms_enabled aquí)
            idWoowup: {
              title: "ID en Woowup",
              type: "string",
              enum: [
                "email",
                "document",
                "telephone",
                "tags",
                "birthdate",
                "gender",
                "first_name",
                "last_name",
                "custom_attributes",
              ],
              enumNames: [
                "email",
                "document (N° documento)",
                "telephone",
                "tags (CSV)",
                "birthdate (YYYY-MM-DD)",
                "gender (F/M)",
                "first_name",
                "last_name",
                "custom_attributes (usar 'Woowup attr key')",
              ],
            },
            woowupAttrKey: {
              title: "Woowup attr key (si eliges 'custom_attributes')",
              type: "string",
            },

            // Master Data libre
            idMD: { title: "ID en Master Data (libre)", type: "string" },

            sendWoowup: { title: "¿Enviar a Woowup?", type: "boolean", default: true },
            sendMD: { title: "¿Enviar a Master Data?", type: "boolean", default: false },
            required: { title: "¿Es obligatorio?", type: "boolean", default: false },
          },
        },
      },
    },
  }

export default CustomForm
