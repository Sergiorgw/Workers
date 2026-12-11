import { supabase } from "../lib/supabase.js";

export const MARKETPLACE_STORAGE_KEY = "contactar-inquiry-tokens-v1";
export const SUBSCRIPTION_STATUSES = ["trial", "active", "past_due", "paused"];
export const INQUIRY_STATUSES = ["pending_acceptance", "in_progress", "completed", "cancelled"];
export const PROFILE_STATUSES = ["draft", "pending_review", "published", "paused"];
export const REVIEW_ASPECTS = [
  "Puntualidad y comunicación",
  "Prolijidad y calidad del trabajo",
  "Cumplimiento del presupuesto",
];

function client() {
  if (!supabase) {
    throw new Error("Falta configurar Supabase. Revisá VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.");
  }
  return supabase;
}

function getErrorMessage(error) {
  const message = error?.message || "";
  const code = error?.code || "";
  if (/invalid login credentials|invalid email or password/i.test(message)) return "Email o contraseña incorrectos.";
  if (/user already registered/i.test(message)) return "Ya existe una cuenta con ese email. Iniciá sesión.";
  if (/email not confirmed/i.test(message)) return "Confirmá tu email antes de iniciar sesión.";
  if (/password should be at least/i.test(message)) return "La contraseña debe tener al menos 8 caracteres.";
  if (/email.*invalid/i.test(message)) return "Ingresá un email válido.";
  if (code === "PGRST106") return "La API de Supabase todavía no expone el schema contactar. Agregalo en la configuración de API.";
  if (code === "PGRST202") return "Falta una función de Contactar en Supabase. Ejecutá supabase/schema.sql.";
  if (code === "42501" || /row-level security|permission denied/i.test(message)) return "No tenés permisos para realizar esta operación.";
  if (code === "23505" || /duplicate key/i.test(message)) return "Ya existe un registro con esos datos.";
  if (/bucket not found/i.test(message)) return "No se encontró el bucket contactar-portfolio. Ejecutá supabase/schema.sql.";
  return message
    ? `No se pudo completar la operación: ${message}`
    : "No se pudo completar la operación. Intentá nuevamente.";
}

function throwIfError(error) {
  if (error) throw new Error(getErrorMessage(error));
}

function validateProfessionalProfile(profile) {
  const fullName = [profile.name, profile.surnameInitial].filter(Boolean).join(" ").trim();
  if (fullName.split(/\s+/).filter(Boolean).length < 2) throw new Error("Ingresá nombre y apellido.");
  const contact = String(profile.contact || "").trim();
  const emailContact = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
  const phoneDigits = contact.replace(/\D/g, "");
  if (!emailContact && (!/^\+?[\d\s().-]+$/.test(contact) || phoneDigits.length < 8 || phoneDigits.length > 15)) {
    throw new Error("Ingresá un email válido o un teléfono con entre 8 y 15 dígitos.");
  }
  const trade = String(profile.trade || "").trim();
  if (trade.length < 3 || /^(otro|oficio|servicios?|profesional)$/i.test(trade)) throw new Error("Elegí un oficio concreto.");
  if (String(profile.location || "").trim().length < 2) throw new Error("Ingresá una localidad o zona de cobertura.");
  if (!Number.isFinite(Number(profile.rate)) || Number(profile.rate) < 500) throw new Error("La tarifa por hora debe ser de al menos $500.");
  const specialty = String(profile.specialty || "").trim();
  if (specialty.length < 8 || specialty.toLocaleLowerCase("es-AR") === trade.toLocaleLowerCase("es-AR")
    || /^(especialidad|servicios generales|lo que sea)$/i.test(specialty)) {
    throw new Error("Describí una especialidad concreta (al menos 8 caracteres).");
  }
  const skills = (profile.skills || []).map((skill) => String(skill).trim()).filter(Boolean);
  if (skills.some((skill) => skill.length < 2)) throw new Error("Cada habilidad debe describir una tarea concreta.");
  const portfolio = profile.portfolio || [];
  if (portfolio.some((project) => project.format === "before-after" && (!project.beforeImage || !project.afterImage))) {
    throw new Error("Completá las fotos del antes y del después, o quitá ese trabajo.");
  }
  const hasWorkSample = portfolio.some((project) => project.format === "before-after"
    ? Boolean(project.beforeImage && project.afterImage)
    : Boolean(project.image || project.images?.length));
  if (!skills.length && !hasWorkSample) throw new Error("Agregá al menos una habilidad concreta o una foto de un trabajo.");
}

async function rpc(name, args = {}) {
  const { data, error } = await client().schema("contactar").rpc(name, args);
  throwIfError(error);
  return data;
}

function readClientTokens() {
  try {
    const raw = localStorage.getItem(MARKETPLACE_STORAGE_KEY);
    if (!raw) return [];
    const tokens = JSON.parse(raw);
    if (!Array.isArray(tokens)) throw new Error();
    return tokens;
  } catch {
    throw new Error("No se pudieron leer los accesos guardados de tus consultas en este navegador.");
  }
}

function saveClientToken(inquiryId, workerId, token) {
  const tokens = readClientTokens().filter((item) => item.inquiryId !== inquiryId);
  tokens.push({ inquiryId, workerId, token });
  try {
    localStorage.setItem(MARKETPLACE_STORAGE_KEY, JSON.stringify(tokens));
  } catch {
    throw new Error("La consulta se creó, pero este navegador no pudo guardar su acceso secreto. Conservá el token de recuperación: " + token);
  }
}

function tokenFor(inquiryId) {
  return readClientTokens().find((item) => item.inquiryId === inquiryId)?.token || null;
}

function mapProfile(row) {
  const profile = {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    surnameInitial: row.surname_initial || "",
    contact: row.contact || "",
    trade: row.trade,
    location: row.location,
    rate: Number(row.rate),
    specialty: row.specialty,
    skills: row.skills || [],
    visitPolicy: row.visit_policy || "",
    available: row.available,
    portfolio: row.portfolio || [],
    profileStatus: row.profile_status,
    rating: 0,
    reviews: 0,
    rehireRate: 0,
    rehireVotes: { positive: 0, total: 0 },
    testimonials: [],
    verification: {
      identityConfirmed: row.identity_confirmed,
      tradeEvidence: row.trade_evidence,
    },
    verified: Boolean(row.identity_confirmed && row.trade_evidence),
    subscription: { status: row.subscription_status },
    serviceCategory: "trade",
    metricsSource: "supabase",
    portfolioSource: row.portfolio?.length ? "professional" : "none",
    initials: `${row.name?.[0] || ""}${row.surname_initial?.[0] || ""}`.toUpperCase(),
  };
  return profile;
}

function mapInquiry(row) {
  return {
    id: row.id,
    workerId: row.worker_id,
    workerName: row.worker_name || "",
    clientToken: row.client_token,
    client: { name: row.client_name, contact: row.client_contact },
    sharedContact: row.shared_contact || "",
    description: row.description,
    area: row.area || "",
    urgency: row.urgency || "",
    status: row.status,
    acceptedAt: row.accepted_at,
    completionRequestedBy: row.completion_requested_by,
    completionRequestedAt: row.completion_requested_at,
    completionAutoConfirmAt: row.completion_auto_confirm_at,
    completionConfirmedAt: row.completion_confirmed_at,
    completionConfirmedBy: row.completion_confirmed_by,
    completionObjectionBy: row.completion_objection_by,
    completionObjectionAt: row.completion_objection_at,
    cancelledBy: row.cancelled_by,
    closedAt: row.closed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messages: (row.messages || []).map((message) => ({
      id: message.id,
      senderRole: message.sender_role,
      senderName: message.sender_name,
      text: message.text,
      createdAt: message.created_at,
    })),
  };
}

function mapReview(row) {
  return {
    id: row.id,
    inquiryId: row.inquiry_id,
    workerId: row.worker_id,
    workerName: row.worker_name || "",
    author: row.author,
    rating: row.rating,
    highlight: row.highlight,
    text: row.text,
    wouldRehire: row.would_rehire,
    workerResponse: row.worker_response || "",
    responseUpdatedAt: row.response_updated_at,
    createdAt: row.created_at,
  };
}

function profilePayload(profile) {
  return {
    name: profile.name,
    surname_initial: profile.surnameInitial || "",
    contact: profile.contact,
    trade: profile.trade,
    location: profile.location,
    rate: Number(profile.rate),
    specialty: profile.specialty,
    skills: profile.skills || [],
    visit_policy: profile.visitPolicy || "",
    available: profile.available !== false,
    portfolio: profile.portfolio || [],
  };
}

async function uploadPortfolio(profile) {
  const currentUser = (await client().auth.getUser()).data.user;
  if (!currentUser) throw new Error("Tu sesión venció. Iniciá sesión nuevamente para guardar las fotos.");
  const projects = [];
  for (const project of profile.portfolio || []) {
    const saved = { ...project };
    for (const field of ["image", "beforeImage", "afterImage"]) {
      const source = saved[field];
      if (!source?.startsWith("data:image/")) continue;
      const response = await fetch(source);
      const blob = await response.blob();
      const path = `${currentUser.id}/${profile.id}/${crypto.randomUUID()}.jpg`;
      const { error } = await client().storage.from("contactar-portfolio").upload(path, blob, {
        contentType: "image/jpeg",
        upsert: false,
      });
      throwIfError(error);
      saved[field] = client().storage.from("contactar-portfolio").getPublicUrl(path).data.publicUrl;
    }
    projects.push(saved);
  }
  return projects;
}

export async function loadProfessionalProfiles() {
  const rows = await rpc("catalog_profiles");
  return (rows || []).map(mapProfile);
}

export async function loadMyProfessionalProfiles() {
  const rows = await rpc("my_profiles");
  return (rows || []).map(mapProfile);
}

export async function loadModerationProfiles() {
  const rows = await rpc("moderation_profiles");
  return (rows || []).map(mapProfile);
}

export async function createProfessionalProfile(profile, password, email) {
  validateProfessionalProfile(profile);
  const normalizedEmail = String(email || "").trim().toLocaleLowerCase("es-AR");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("Ingresá un email válido para crear tu cuenta profesional.");
  }
  if (String(password || "").length < 8 || String(password).length > 128) {
    throw new Error("La contraseña debe tener entre 8 y 128 caracteres.");
  }
  const signupProfile = profilePayload(profile);
  const { data, error } = await client().auth.signUp({
    email: normalizedEmail,
    password,
    options: { data: { contactar_profile: signupProfile } },
  });
  throwIfError(error);
  if (data.user?.identities?.length === 0) throw new Error("Ya existe una cuenta con ese email. Iniciá sesión.");
  if (!data.session) {
    return { pendingConfirmation: true, profile: null };
  }

  const profiles = await loadMyProfessionalProfiles();
  let createdProfile = profiles.find((item) => item.ownerId === data.user.id);
  if (!createdProfile) throw new Error("La cuenta se creó, pero no se pudo inicializar el perfil. Contactá al equipo de Contactar.");
  const portfolio = await uploadPortfolio({ ...profile, id: createdProfile.id });
  const saved = await rpc("save_my_profile", {
    p_profile: { ...profilePayload(profile), portfolio },
  });
  createdProfile = mapProfile(saved);
  return createdProfile;
}

export async function authenticateProfessional(email, password) {
  const normalizedEmail = String(email || "").trim().toLocaleLowerCase("es-AR");
  const { data, error } = await client().auth.signInWithPassword({ email: normalizedEmail, password });
  throwIfError(error);
  const role = data.user.app_metadata?.role || null;
  const profiles = await loadMyProfessionalProfiles();
  const profile = profiles.find((item) => item.ownerId === data.user.id);
  if (!profile && role !== "moderator") throw new Error("La cuenta no tiene un perfil profesional asociado.");
  return { profile: profile || null, role };
}

export async function signOutProfessional() {
  const { error } = await client().auth.signOut();
  throwIfError(error);
}

export async function updateProfessionalProfile(profileId, ownerId, changes) {
  validateProfessionalProfile(changes);
  const portfolio = await uploadPortfolio({ ...changes, id: profileId });
  const saved = await rpc("save_my_profile", {
    p_profile: { ...profilePayload(changes), portfolio },
  });
  return mapProfile(saved);
}

export async function moderateProfessionalProfile(profileId, changes) {
  const updated = {};
  if (changes.profileStatus) updated.profile_status = changes.profileStatus;
  if (typeof changes.identityConfirmed === "boolean") updated.identity_confirmed = changes.identityConfirmed;
  if (typeof changes.tradeEvidence === "boolean") updated.trade_evidence = changes.tradeEvidence;
  return mapProfile(await rpc("moderate_profile", { p_profile_id: profileId, p_changes: updated }));
}

export async function loadInquiriesForWorker(workerId, ownerId) {
  if (ownerId) {
    const rows = await rpc("list_my_inquiries", { p_worker_id: workerId });
    return (rows || []).map(mapInquiry);
  }
  const tokens = readClientTokens().filter((item) => item.workerId === workerId);
  const result = await Promise.all(tokens.map(async ({ inquiryId, token }) => {
    try {
      const row = await rpc("get_inquiry", { p_inquiry_id: inquiryId, p_client_token: token });
      return row ? mapInquiry(row) : null;
    } catch (error) {
      if (/no tenés acceso|not found/i.test(error.message)) return null;
      throw error;
    }
  }));
  return result.filter(Boolean);
}

export async function loadInquiry(inquiryId) {
  const row = await rpc("get_inquiry", { p_inquiry_id: inquiryId, p_client_token: tokenFor(inquiryId) });
  return row ? mapInquiry(row) : null;
}

export async function loadReviews() {
  const rows = await rpc("public_reviews");
  return (rows || []).map(mapReview);
}

export async function loadReviewsForWorker(workerId) {
  return (await loadReviews()).filter((review) => review.workerId === workerId);
}

export async function loadReviewForInquiry(inquiryId) {
  return (await loadReviews()).find((review) => review.inquiryId === inquiryId) || null;
}

export async function createInquiry({ workerId, clientName, contact, description, area, urgency }) {
  if (typeof workerId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workerId)) {
    throw new Error("Este perfil es de demostración y no puede recibir consultas en línea. Elegí un perfil real publicado.");
  }
  const result = await rpc("create_inquiry", {
    p_worker_id: workerId,
    p_client_name: clientName.trim(),
    p_client_contact: contact.trim(),
    p_description: description.trim(),
    p_area: area.trim(),
    p_urgency: urgency,
  });
  const inquiry = mapInquiry(result.inquiry);
  saveClientToken(inquiry.id, workerId, result.client_token);
  return inquiry;
}

export async function acceptInquiry(inquiryId, ownerId) {
  return mapInquiry(await rpc("accept_inquiry", { p_inquiry_id: inquiryId, p_accept: true }));
}

export async function addInquiryMessage(inquiryId, { senderRole, text }) {
  if (!["client", "professional"].includes(senderRole)) throw new Error("El rol del remitente no es válido.");
  const row = await rpc("send_inquiry_message", {
    p_inquiry_id: inquiryId,
    p_text: text.trim(),
    p_client_token: senderRole === "client" ? tokenFor(inquiryId) : null,
  });
  return mapInquiry(row);
}

export async function updateInquiryStatus(inquiryId, status, actor) {
  const action = status === "completed" ? "request_completion" : status === "cancelled" ? "cancel" : "";
  if (!action) throw new Error("El cierre solicitado no es válido.");
  return mapInquiry(await rpc("update_inquiry", {
    p_inquiry_id: inquiryId,
    p_action: action,
    p_actor: actor,
    p_client_token: actor === "client" ? tokenFor(inquiryId) : null,
  }));
}

export async function confirmInquiryCompletion(inquiryId, actor) {
  return mapInquiry(await rpc("update_inquiry", {
    p_inquiry_id: inquiryId,
    p_action: "confirm_completion",
    p_actor: actor,
    p_client_token: actor === "client" ? tokenFor(inquiryId) : null,
  }));
}

export async function objectInquiryCompletion(inquiryId, actor) {
  return mapInquiry(await rpc("update_inquiry", {
    p_inquiry_id: inquiryId,
    p_action: "object_completion",
    p_actor: actor,
    p_client_token: actor === "client" ? tokenFor(inquiryId) : null,
  }));
}

export async function createInquiryReview({ inquiryId, rating, highlight, text, wouldRehire }) {
  const row = await rpc("create_review", {
    p_inquiry_id: inquiryId,
    p_rating: rating,
    p_highlight: highlight,
    p_text: text.trim(),
    p_would_rehire: wouldRehire,
    p_client_token: tokenFor(inquiryId),
  });
  return mapReview(row);
}

export async function addReviewResponse(reviewId, workerId, text, ownerId) {
  const row = await rpc("respond_review", { p_review_id: reviewId, p_text: text.trim() });
  return mapReview(row);
}
