import React, { useMemo, useState } from "react";
import { Bell, Check, ChevronDown, ChevronLeft, ChevronRight, MapPin, Search, SlidersHorizontal, Star, Wrench, UserRound, X, Sun, Moon, ShieldCheck, Clock3, Send, ArrowLeft, Plus } from "lucide-react";
import { formatRate, withLocalReviews, workers } from "./data/worker-list.js";
import { acceptInquiry, addInquiryMessage, addReviewResponse, authenticateProfessional, confirmInquiryCompletion, createInquiry, createInquiryReview, createProfessionalProfile, loadInquiry, loadInquiriesForWorker, loadReviewForInquiry, loadReviews, loadProfessionalProfiles, loadModerationProfiles, moderateProfessionalProfile, objectInquiryCompletion, signOutProfessional, updateInquiryStatus, updateProfessionalProfile, REVIEW_ASPECTS, PROFILE_STATUSES } from "./data/marketplace-store.js";

const trades = ["Plomería", "Electricidad", "Pintura", "Carpintería"];
const locations = ["Posadas", "Garupá", "Candelaria", "Oberá", "Corrientes"];
const tradeMatches = {
  "Plomería": ["plomer", "plomería"],
  "Electricidad": ["electricista", "electricidad"],
  "Pintura": ["pintor", "pintora", "pintura"],
  "Carpintería": ["carpinter", "carpintería"],
};
const quickReplies = [
  "Hola, ¿me pasás una foto o más detalle del problema?",
  "Paso por la zona mañana, ¿qué horario te queda bien?",
  "Por esta semana tengo la agenda completa, te aviso si se libera un lugar.",
];
const inquiryStatusLabels = {
  pending_acceptance: "Pendiente de aceptación",
  in_progress: "En conversación",
  completed: "Trabajo finalizado",
  cancelled: "No se concretó",
};
const profileStatusLabels = {
  draft: "Borrador",
  pending_review: "Pendiente de revisión",
  published: "Publicado",
  paused: "Pausado",
};

function InquiryStatusBadge({ status }) {
  return <span className={`inquiry-status status-${status}`}>{inquiryStatusLabels[status] || "Solicitud pendiente"}</span>;
}

function hasAcceptedInquiry(inquiry) {
  return Boolean(inquiry.acceptedAt)
    || ["in_progress", "completed"].includes(inquiry.status)
    || inquiry.messages?.some((message) => message.senderRole === "professional");
}

function completionObjectionMessage(inquiry, viewer) {
  if (!inquiry.completionObjectionAt) return null;
  return inquiry.completionObjectionBy === viewer
    ? "Marcaste que hay algo pendiente. Pueden seguir conversando para aclararlo."
    : `${inquiry.completionObjectionBy === "professional" ? "El profesional" : "El cliente"} indicó que hay algo pendiente. Pueden seguir conversando para aclararlo.`;
}

function clientThreadNotice(inquiry) {
  if (inquiry.status === "pending_acceptance") {
    return "La solicitud se envió al profesional. El hilo se habilitará cuando la acepte.";
  }
  if (inquiry.status === "completed" && inquiry.completionConfirmedAt) {
    return inquiry.completionConfirmedBy === "automatic"
      ? "El cierre se confirmó automáticamente. Ya podés dejar una reseña del trabajo."
      : "El trabajo finalizado quedó confirmado. Ya podés dejar una reseña del trabajo.";
  }
  if (inquiry.status === "completed" && inquiry.completionRequestedBy === "client") {
    return "Marcaste este trabajo como finalizado. Si el profesional no responde en unos días, el cierre se confirma automáticamente.";
  }
  if (inquiry.status === "completed" && inquiry.completionRequestedBy === "professional") {
    return "El profesional marcó este trabajo como finalizado. Confirmá si se concretó o avisá si hay algo pendiente.";
  }
  if (inquiry.status === "cancelled") {
    if (!hasAcceptedInquiry(inquiry) && inquiry.cancelledBy === "professional") {
      return "El profesional no pudo aceptar la solicitud. No se abrió un hilo de conversación.";
    }
    if (!hasAcceptedInquiry(inquiry) && inquiry.cancelledBy === "client") {
      return "Cancelaste la solicitud antes de que fuera aceptada. No se abrió un hilo de conversación.";
    }
    return "La consulta se cerró como “No se concretó”. No se habilita una reseña de trabajo realizado.";
  }
  return completionObjectionMessage(inquiry, "client")
    || (inquiry.status === "in_progress"
      ? "El profesional respondió. Pueden seguir coordinando por este hilo."
      : "La consulta quedó guardada en este navegador para que el profesional pueda verla en su panel.");
}

function InquiryLifecycleControls({ inquiry, actor, onAction, busy = false }) {
  const [confirmingCancellation, setConfirmingCancellation] = useState(false);
  const waitingForOtherParty = inquiry.status === "completed"
    && !inquiry.completionConfirmedAt
    && inquiry.completionRequestedBy !== actor;
  const pendingFromSelf = inquiry.status === "completed"
    && !inquiry.completionConfirmedAt
    && inquiry.completionRequestedBy === actor;

  if (inquiry.status === "pending_acceptance" && actor === "professional") {
    return <div className="inquiry-lifecycle request-decision">
      <button type="button" className="lifecycle-complete" disabled={busy} onClick={() => onAction("accept")}>Aceptar solicitud</button>
      <button type="button" className="lifecycle-cancel" disabled={busy} onClick={() => onAction("cancelled")}>Rechazar solicitud</button>
    </div>;
  }

  if (inquiry.status === "in_progress") {
    return <div className="inquiry-lifecycle">
      {confirmingCancellation ? <div className="inquiry-cancel-confirm" role="group" aria-label="Confirmar cierre de consulta">
        <p>¿Cerrar esta consulta? No se podrá seguir conversando ni dejar una reseña de trabajo.</p>
        <button type="button" onClick={() => setConfirmingCancellation(false)}>Volver</button>
        <button type="button" className="cancel-confirm-button" disabled={busy} onClick={() => onAction("cancelled")}>Sí, cerrar consulta</button>
      </div> : <>
        <button type="button" className="lifecycle-complete" disabled={busy} onClick={() => onAction("completed")}>Trabajo finalizado</button>
        <button type="button" className="lifecycle-cancel" disabled={busy} onClick={() => setConfirmingCancellation(true)}>No se concretó</button>
      </>}
    </div>;
  }

  if (waitingForOtherParty) {
    return <div className="inquiry-lifecycle pending-confirmation">
      <p>La otra parte marcó el trabajo como finalizado. Si no hay objeciones, se confirma automáticamente en unos días.</p>
      <button type="button" className="lifecycle-complete" disabled={busy} onClick={() => onAction("confirm")}>Confirmar finalización</button>
      <button type="button" className="lifecycle-cancel" disabled={busy} onClick={() => onAction("object")}>Tengo una objeción</button>
    </div>;
  }

  if (pendingFromSelf) {
    return <p className="completion-pending-note">Marcaste este trabajo como finalizado. Si la otra parte no responde en unos días, el cierre se confirma automáticamente.</p>;
  }

  if (inquiry.status === "completed") {
    return <p className="completion-pending-note">{inquiry.completionConfirmedBy === "automatic" ? "El cierre se confirmó automáticamente." : "El trabajo finalizado quedó confirmado."}</p>;
  }
  return null;
}

function BrandMark() {
  return <div className="brand-mark" aria-hidden="true"><span /><span /><span /></div>;
}

function FilterGroup({ title, children }) {
  return <section className="filter-group"><h3>{title}</h3>{children}</section>;
}

function VerificationBadge({ worker, detail = false }) {
  const className = detail ? "detail-verified" : "verified";
  if (worker.verified) {
    return <span className={`${className} verification-confirmed`}><Check size={13} />Identidad y oficio revisados</span>;
  }
  return <span className={`${className} verification-pending`}>Sin verificar</span>;
}

function WorkerInfoAside({ onOffer }) {
  return <aside className="worker-aside" aria-label="Información para profesionales y clientes">
    <section className="worker-promo">
      <span className="promo-icon"><Wrench size={16} /></span>
      <span className="section-kicker">PARA PROFESIONALES</span>
      <h2>¿Ofrecés servicios para el hogar?</h2>
      <p>Sumá tu perfil y recibí consultas en tu zona.</p>
      <button className="promo-action" type="button" onClick={onOffer}>Crear mi perfil <ArrowLeft size={13} /></button>
    </section>
    <p className="worker-aside-note"><Check size={14} />Tarifas, disponibilidad y perfiles de ejemplo; aún no están verificados.</p>
  </aside>;
}

function FilterSidebar({ selectedTrades, setSelectedTrades, location, setLocation, maxRate, setMaxRate, availableOnly, setAvailableOnly, clearFilters, activeCount, mobileOpen, closeMobile }) {
  const toggleTrade = (trade) => setSelectedTrades((current) => current.includes(trade) ? current.filter((item) => item !== trade) : [...current, trade]);
  return <>
    {mobileOpen && <button type="button" className="filter-backdrop" aria-label="Cerrar filtros" onClick={closeMobile} />}
    <aside className={`filter-sidebar ${mobileOpen ? "mobile-open" : ""}`} aria-label="Filtros del catálogo">
      <div className="sidebar-heading"><div><span className="section-kicker">PERSONALIZÁ TU BÚSQUEDA</span><h2>Filtros</h2></div><button type="button" className="close-filters" onClick={closeMobile} aria-label="Cerrar filtros"><X size={18} /></button></div>
      <FilterGroup title="Oficio / rubro">
        {trades.map((trade) => <label className="filter-option" key={trade}><input type="checkbox" checked={selectedTrades.includes(trade)} onChange={() => toggleTrade(trade)} /><span className="custom-checkbox"><Check size={12} /></span><span>{trade}</span></label>)}
      </FilterGroup>
      <FilterGroup title="Zona / localidad">
        <div className="select-wrap"><MapPin size={14} /><select value={location} onChange={(event) => setLocation(event.target.value)} aria-label="Filtrar por localidad"><option value="">Todas las zonas</option>{locations.map((place) => <option key={place} value={place}>{place}</option>)}</select><ChevronDown size={13} /></div>
      </FilterGroup>
      <FilterGroup title="Tarifa por hora"><div className="price-label"><span>Hasta</span><strong>{formatRate(maxRate)}</strong></div><input className="price-range" type="range" min="10000" max="30000" step="500" value={maxRate} onChange={(event) => setMaxRate(Number(event.target.value))} aria-label="Tarifa máxima por hora" /><div className="range-limits"><span>$10.000</span><span>$30.000+</span></div></FilterGroup>
      <FilterGroup title="Disponibilidad"><label className="filter-option availability-option"><input type="checkbox" checked={availableOnly} onChange={(event) => setAvailableOnly(event.target.checked)} /><span className="custom-checkbox"><Check size={12} /></span><span>Solo disponibles hoy</span></label></FilterGroup>
      <button type="button" className="clear-filters" onClick={clearFilters}>Limpiar filtros{activeCount > 0 && <span>{activeCount}</span>}</button>
    </aside>
  </>;
}

function WorkerCard({ worker }) {
  const [imageFailed, setImageFailed] = useState(false);
  const metricsAreDemo = worker.metricsSource === "demo";
  return (
    <article className="worker-card">
      <button type="button" className="worker-card-trigger" onClick={() => worker.onSelect(worker.id)} aria-label={`Ver perfil de ${worker.trade}, ${worker.name}, ${worker.rating.toFixed(1)} estrellas`} />
      <div className="card-topline"><span className="trade-tag">{worker.trade}</span><VerificationBadge worker={worker} /></div>
      <h2 className="rate">{formatRate(worker.rate)}<span> / hora</span></h2>
      <p className="rate-note">Tarifa de referencia</p>
      <div className="worker-person"><div className="avatar-wrap">{!imageFailed ? <img src={worker.avatar} alt="" onError={() => setImageFailed(true)} /> : <span className="avatar-fallback">{worker.initials}</span>}{worker.available && <i className="online-dot" aria-label="Disponible" />}</div>
        <div className="person-copy"><strong>{worker.name}</strong><span><MapPin size={12} />{worker.location}</span></div>
      </div>
      <div className="rating worker-rating" aria-label={`Promedio de calificaciones de reseñas: ${worker.rating.toFixed(1)} de 5, basado en ${worker.reviews} opiniones${metricsAreDemo ? "; dato de demostración" : ""}`}>
        <Star size={14} fill="currentColor" strokeWidth={1.6} />
        <strong>{worker.rating.toFixed(1)}</strong>
        <span>promedio de calificaciones · {worker.reviews} opiniones{metricsAreDemo ? " · demo" : ""}</span>
      </div>
      <div className="card-footer"><span>{worker.specialty}</span><span className={worker.available ? "availability" : "availability busy"}><i />{worker.available ? "Disponible" : "Agenda completa"}</span></div>
    </article>
  );
}

function WorkerDetail({ worker, onClose, localReviews, setLocalReviews }) {
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({ name: "", contact: "", description: "", area: "", urgency: "Esta semana" });
  const [inquiry, setInquiry] = useState(null);
  const [savedInquiries, setSavedInquiries] = useState([]);
  const [savingRequest, setSavingRequest] = useState(false);
  const [savingReply, setSavingReply] = useState(false);
  const [savingAction, setSavingAction] = useState(false);
  const [savingReview, setSavingReview] = useState(false);
  const [reply, setReply] = useState("");
  const [threadNotice, setThreadNotice] = useState("");
  const [review, setReview] = useState(null);
  const [reviewForm, setReviewForm] = useState({ rating: 5, highlight: REVIEW_ASPECTS[0], text: "", wouldRehire: "yes" });
  const [reviewNotice, setReviewNotice] = useState("");
  const [activePortfolioIndex, setActivePortfolioIndex] = useState(null);
  const [reviewPage, setReviewPage] = useState(1);
  React.useEffect(() => {
    let active = true;
    const refreshInquiries = async () => {
      try {
        const latestInquiries = await loadInquiriesForWorker(worker.id);
        if (!active) return;
        setSavedInquiries(latestInquiries);
        if (!inquiry?.id) return;
        const latestInquiry = latestInquiries.find((item) => item.id === inquiry.id);
        if (!latestInquiry || latestInquiry.updatedAt === inquiry.updatedAt) return;
        if (!hasAcceptedInquiry(inquiry) && hasAcceptedInquiry(latestInquiry)) {
          setThreadNotice("El profesional aceptó la solicitud. Ya podés escribir en el hilo.");
        }
        setInquiry(latestInquiry);
      } catch (error) {
        if (active) setThreadNotice(error instanceof Error ? error.message : "No se pudieron actualizar las consultas.");
      }
    };
    refreshInquiries();
    const refreshTimer = window.setInterval(refreshInquiries, 10000);
    return () => { active = false; window.clearInterval(refreshTimer); };
  }, [worker.id, inquiry?.id, inquiry?.updatedAt]);
  const portfolio = worker.portfolio || [];
  const portfolioProjects = portfolio.map((project) => {
    let images;
    if (worker.serviceCategory === "care") {
      const carePhotos = project.images || (project.image ? [project.image] : []);
      images = carePhotos.map((image, index) => ({
        label: carePhotos.length > 1 ? `Foto ${index + 1}` : "Foto",
        image,
      }));
    } else if (project.format === "before-after") {
      images = [
        { label: "Antes", image: project.beforeImage },
        { label: "Después", image: project.afterImage },
      ];
    } else if (project.format === "collection") {
      const collectionPhotos = project.images || (project.image ? [project.image] : []);
      images = collectionPhotos.map((image, index) => ({
        label: collectionPhotos.length > 1 ? `Foto ${index + 1}` : "Foto",
        image,
      }));
    } else {
      images = [{ label: "Resultado", image: project.image }];
    }

    return {
      ...project,
      photos: images
        .filter((photo) => photo.image)
        .map((photo) => ({ ...photo, title: project.title })),
    };
  });
  const portfolioPhotos = portfolioProjects.flatMap((project) => project.photos);
  const activePortfolioItem = activePortfolioIndex === null ? null : portfolioPhotos[activePortfolioIndex];
  const reviews = worker.testimonials || [];
  const reviewsPerPage = 3;
  const reviewPageCount = Math.ceil(reviews.length / reviewsPerPage);
  const visibleReviews = reviews.slice((reviewPage - 1) * reviewsPerPage, reviewPage * reviewsPerPage);
  const firstVisiblePage = Math.max(1, Math.min(reviewPage - 2, reviewPageCount - 4));
  const visiblePageNumbers = Array.from(
    { length: Math.min(5, reviewPageCount) },
    (_, index) => firstVisiblePage + index
  );
  const metricsAreDemo = worker.metricsSource === "demo";
  React.useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, []);
  React.useEffect(() => {
    if (!inquiry) return;
    let active = true;
    loadReviewForInquiry(inquiry.id).then((savedReview) => {
      if (active) setReview(localReviews.find((item) => item.inquiryId === inquiry.id) || savedReview);
    }).catch((error) => {
      if (active) setReviewNotice(error instanceof Error ? error.message : "No se pudo cargar la reseña.");
    });
    return () => { active = false; };
  }, [inquiry?.id, localReviews]);
  React.useEffect(() => {
    const handleKey = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (activePortfolioIndex !== null) {
        setActivePortfolioIndex(null);
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [activePortfolioIndex, onClose]);
  const showPreviousPortfolioItem = () => {
    setActivePortfolioIndex((current) => (current - 1 + portfolioPhotos.length) % portfolioPhotos.length);
  };
  const showNextPortfolioItem = () => {
    setActivePortfolioIndex((current) => (current + 1) % portfolioPhotos.length);
  };
  const submitRequest = async (event) => {
    event.preventDefault();
    setSavingRequest(true);
    try {
      const createdInquiry = await createInquiry({
        workerId: worker.id,
        workerName: `${worker.name} ${worker.surnameInitial || ""}`.trim(),
        clientName: form.name.trim(),
        contact: form.contact.trim(),
        description: form.description.trim(),
        area: form.area.trim(),
        urgency: form.urgency,
      });
      setInquiry(createdInquiry);
      setSavedInquiries((current) => [...current, createdInquiry]);
      setReview(null);
      setThreadNotice("");
      setSent(true);
    } catch (error) {
      setThreadNotice(error instanceof Error ? error.message : "No se pudo crear la consulta.");
    } finally {
      setSavingRequest(false);
    }
  };
  const sendReply = async (event) => {
    event.preventDefault();
    const text = reply.trim();
    if (!text || !inquiry) return;
    setSavingReply(true);
    try {
      const updatedInquiry = await addInquiryMessage(inquiry.id, { senderRole: "client", senderName: form.name, text });
      setInquiry(updatedInquiry);
      setSavedInquiries((current) => current.map((item) => item.id === updatedInquiry.id ? updatedInquiry : item));
      setReply("");
      setThreadNotice("");
    } catch (error) {
      setThreadNotice(error instanceof Error ? error.message : "No se pudo enviar el mensaje.");
    } finally {
      setSavingReply(false);
    }
  };
  const handleInquiryAction = async (action) => {
    if (!inquiry) return;
    setSavingAction(true);
    try {
      const updatedInquiry = action === "confirm"
        ? await confirmInquiryCompletion(inquiry.id, "client")
        : action === "object"
          ? await objectInquiryCompletion(inquiry.id, "client")
          : await updateInquiryStatus(inquiry.id, action, "client");
      setInquiry(updatedInquiry);
      setSavedInquiries((current) => current.map((item) => item.id === updatedInquiry.id ? updatedInquiry : item));
      setThreadNotice(action === "completed"
        ? "Marcaste este trabajo como finalizado. Si el profesional no responde en unos días, el cierre se confirma automáticamente."
        : action === "cancelled"
          ? "La consulta quedó cerrada como “No se concretó”. No se habilita una reseña de trabajo realizado."
          : action === "object"
            ? "La finalización quedó objetada; pueden seguir conversando para aclarar lo pendiente."
            : action === "confirm"
              ? "Confirmaste que el trabajo se realizó."
              : "");
    } catch (error) {
      setThreadNotice(error instanceof Error ? error.message : "No se pudo actualizar la consulta.");
    } finally {
      setSavingAction(false);
    }
  };
  const openSavedInquiry = async (savedInquiry) => {
    try {
    const currentInquiry = await loadInquiry(savedInquiry.id) || savedInquiry;
    setInquiry(currentInquiry);
    setSavedInquiries((current) => current.map((item) => item.id === currentInquiry.id ? currentInquiry : item));
    setForm((current) => ({ ...current, name: currentInquiry.client?.name || "" }));
    setReply("");
    setReview(await loadReviewForInquiry(currentInquiry.id));
    setReviewForm({ rating: 5, highlight: REVIEW_ASPECTS[0], text: "", wouldRehire: "yes" });
    setReviewNotice("");
    setThreadNotice("");
    setSent(true);
    setShowRequestForm(true);
    } catch (error) {
      setThreadNotice(error instanceof Error ? error.message : "No se pudo abrir la consulta.");
    }
  };
  const submitReview = async (event) => {
    event.preventDefault();
    if (!inquiry) return;
    setSavingReview(true);
    try {
      const createdReview = await createInquiryReview({
        inquiryId: inquiry.id,
        rating: reviewForm.rating,
        highlight: reviewForm.highlight,
        text: reviewForm.text,
        wouldRehire: reviewForm.wouldRehire === "yes",
      });
      setReview(createdReview);
      setLocalReviews(await loadReviews());
      setReviewNotice("Gracias por compartir tu experiencia. La reseña quedó guardada en Contactar.");
    } catch (error) {
      setReviewNotice(error instanceof Error ? error.message : "No se pudo guardar la reseña.");
    } finally {
      setSavingReview(false);
    }
  };
  return <div className="detail-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="detail-panel" role="dialog" aria-modal="true" aria-labelledby="detail-title">
      <button type="button" className="detail-close" onClick={onClose} aria-label="Cerrar perfil"><X size={19} /></button>
      <div className="detail-scroll">
        <button type="button" className="detail-back" onClick={onClose}><ArrowLeft size={15} />Volver al catálogo</button>
        <div className="detail-profile-head"><div className="detail-avatar"><img src={worker.avatar} alt={`Foto de ${worker.name}`} /></div><div className="detail-identity"><span className="detail-trade">{worker.trade}</span><h2 id="detail-title">{worker.name} {worker.surnameInitial || ""}</h2><div className="detail-badges"><VerificationBadge worker={worker} detail /><span className={worker.available ? "detail-status" : "detail-status unavailable"}><i />{worker.available ? "Disponible" : "Agenda completa"}</span></div></div></div>
        <div className="detail-meta"><span><MapPin size={15} />{worker.location}</span></div>
        <div className="detail-rate"><div><span>Tarifa de referencia</span><strong>{formatRate(worker.rate)} <small>/ hora</small></strong></div><span className="rate-icon"><Clock3 size={18} /></span></div>
        <p className="visit-policy">{worker.visitPolicy || "Consultá por visita diagnóstica y materiales al solicitar el presupuesto."}</p>
        <section className="detail-section"><h3>Especialidades</h3><div className="skill-list">{(worker.skills || [worker.specialty]).map((skill) => <span key={skill}>{skill}</span>)}</div></section>
        <section className="detail-section">
          <h3>{worker.serviceCategory === "care" ? "Fotos" : "Trabajos realizados"}</h3>
          <p className="portfolio-guidance">Fotos de referencia compartidas por el profesional.</p>
          {worker.portfolioSource === "demo" && <p className="demo-disclaimer">Imágenes ilustrativas de perfiles de demostración.</p>}
          {portfolioProjects.some((project) => project.photos.length > 0) ? <div className="portfolio-grid">
            {portfolioProjects.map((project) => <article className="portfolio-project" key={project.title}>
              <h4>{project.title}</h4>
              <div className={`portfolio-project-photos ${project.photos.length > 1 ? "multiple" : "single"}`}>
                {project.photos.map((photo) => <button className="portfolio-item" type="button" key={`${project.title}-${photo.label}`} onClick={() => setActivePortfolioIndex(portfolioPhotos.indexOf(photo))} aria-label={`Ampliar foto ${photo.label.toLowerCase()} de ${project.title}`}>
                  <img src={photo.image} alt="" />
                  <span>{photo.label}</span>
                </button>)}
              </div>
            </article>)}
          </div> : <p className="portfolio-empty">Todavía no compartió fotos de sus trabajos.</p>}
        </section>
        <section className="detail-section reviews-section">
          <div className="reviews-title"><h3>Lo que cuentan sus clientes</h3><span><Star size={13} fill="currentColor" />Promedio {worker.rating.toFixed(1)} / 5</span></div>
          <div className="recommendation-metric"><strong>{worker.rehireRate}%</strong><span>volverían a contratar · dato demo, separado del promedio de estrellas</span></div>
          <p className="demo-disclaimer">{metricsAreDemo ? "Opiniones y calificaciones de ejemplo: no están verificadas ni asociadas a trabajos reales." : "Opiniones asociadas a trabajos confirmados."}</p>
          {visibleReviews.map((review) => <article className="review-card" key={review.id}>
            <div className="review-top"><strong>{review.author}</strong><span>{review.date}</span></div>
            <div className="review-stars" aria-label={`${review.rating.toFixed(1)} de 5 estrellas`}>{"★".repeat(Math.round(review.rating))}<span>{review.rating.toFixed(1)}</span></div>
            <span className="review-highlight">{review.highlight}</span>
            <p>{review.text}</p>
            {review.wouldRehire !== undefined && <span className="review-rehire">Volvería a contratar: {review.wouldRehire ? "Sí" : "No"}</span>}
            {review.workerResponse && <div className="review-response"><strong>Respuesta del profesional</strong><p>{review.workerResponse}</p></div>}
          </article>)}
          {reviews.length === 0 && <p className="portfolio-empty">Todavía no hay reseñas.</p>}
          {reviewPageCount > 1 && <nav className="reviews-pagination" aria-label="Páginas de reseñas">
            <button type="button" onClick={() => setReviewPage((page) => page - 1)} disabled={reviewPage === 1} aria-label="Página anterior"><ChevronLeft size={16} /></button>
            {visiblePageNumbers.map((page) => <button type="button" key={page} className={reviewPage === page ? "active" : ""} onClick={() => setReviewPage(page)} aria-current={reviewPage === page ? "page" : undefined} aria-label={`Página ${page}`}>{page}</button>)}
            <button type="button" onClick={() => setReviewPage((page) => page + 1)} disabled={reviewPage === reviewPageCount} aria-label="Página siguiente"><ChevronRight size={16} /></button>
          </nav>}
        </section>
        <section className="request-section"><div className="request-heading"><div><h3>¿Tenés un trabajo en mente?</h3><p>Contale brevemente qué necesitás.</p></div><span className="request-icon"><Send size={16} /></span></div>
          {!showRequestForm && savedInquiries.length > 0 && <div className="recent-inquiries"><span>Continuar una consulta de este navegador</span>{savedInquiries.map((savedInquiry) => <button type="button" key={savedInquiry.id} onClick={() => openSavedInquiry(savedInquiry)}><strong>{savedInquiry.client?.name || "Cliente"} · {inquiryStatusLabels[savedInquiry.status]}</strong><span>{savedInquiry.area || "Zona sin especificar"} · {new Date(savedInquiry.updatedAt).toLocaleDateString("es-AR")}</span></button>)}</div>}
          {!showRequestForm && worker.metricsSource === "demo" && <p className="form-note">Este perfil es de ejemplo. Las consultas en línea están disponibles en perfiles reales publicados.</p>}
          {!showRequestForm && worker.metricsSource !== "demo" && <button type="button" className="request-open" onClick={() => setShowRequestForm(true)}>Solicitar presupuesto</button>}
          {showRequestForm && (sent ? <div className="request-thread">
            {inquiry && (!hasAcceptedInquiry(inquiry) ? <div className="request-pending">
              <div className="thread-heading"><strong>{inquiry.status === "pending_acceptance" ? "Solicitud enviada" : "Solicitud cerrada"}</strong><InquiryStatusBadge status={inquiry.status} /></div>
              <div className="thread-notice">
                <strong>{inquiryStatusLabels[inquiry.status]}</strong>
                <p>{clientThreadNotice(inquiry)}</p>
              </div>
              <div className="thread-details">
                <p><strong>Zona:</strong> {inquiry.area || "Sin especificar"} <span>·</span> <strong>Disponibilidad:</strong> {inquiry.urgency || "Sin especificar"}</p>
                <p>{inquiry.description}</p>
              </div>
              {threadNotice && <p className="portal-notice" role="status">{threadNotice}</p>}
              {inquiry.status === "cancelled" && <button type="button" className="request-open" onClick={() => { setSent(false); setInquiry(null); setThreadNotice(""); }}>Preparar otra solicitud</button>}
            </div> : <>
              <div className="thread-heading"><strong>Hilo de coordinación</strong><InquiryStatusBadge status={inquiry.status} /></div>
              <div className="thread-notice">
                <strong>{inquiryStatusLabels[inquiry.status]}</strong>
                <p>{clientThreadNotice(inquiry)}</p>
              </div>
              <div className="thread-details">
                <p><strong>Zona:</strong> {inquiry.area || "Sin especificar"} <span>·</span> <strong>Disponibilidad:</strong> {inquiry.urgency || "Sin especificar"}</p>
                <p>{inquiry.description}</p>
              </div>
              {inquiry.sharedContact && ["in_progress", "completed"].includes(inquiry.status) && <div className="shared-contact">
                <strong>Contacto compartido por el profesional</strong>
                <a href={inquiry.sharedContact.includes("@")
                  ? `mailto:${inquiry.sharedContact}`
                  : `tel:${inquiry.sharedContact.replace(/[^\d+]/g, "")}`}>
                  {inquiry.sharedContact}
                </a>
              </div>}
              <div className="thread-messages">{inquiry.messages?.length ? inquiry.messages.map((message) => <article className={`thread-message ${message.senderRole === "professional" ? "from-professional" : "from-client"}`} key={message.id}>
                <strong>{message.senderRole === "professional" ? "Profesional" : `${message.senderName || inquiry.client?.name || "Cliente"} · cliente`}</strong>
                <p>{message.text}</p>
              </article>) : <p className="thread-empty">Todavía no hay mensajes en esta consulta.</p>}</div>
              <InquiryLifecycleControls inquiry={inquiry} actor="client" onAction={handleInquiryAction} busy={savingAction} />
              {threadNotice && <p className="portal-notice" role="status">{threadNotice}</p>}
              {inquiry.status === "in_progress" && inquiry.acceptedAt ? <form className="thread-reply" onSubmit={sendReply}>
                <label htmlFor="thread-reply">Agregar un mensaje</label>
                <textarea id="thread-reply" rows="2" maxLength="500" placeholder="Por ejemplo: puedo mandar una foto o coordinar una visita..." value={reply} onChange={(event) => setReply(event.target.value)} />
                <button className="request-submit" type="submit" disabled={!reply.trim() || savingReply}>{savingReply ? "Enviando..." : "Agregar al hilo"} <Send size={14} /></button>
              </form> : <p className="thread-closed-note">Este hilo está cerrado y ya no admite mensajes.</p>}
              {inquiry.status === "completed" && (review ? <article className="review-saved">
                <strong>Tu reseña quedó guardada en Contactar</strong>
                <span className="review-stars" aria-label={`${review.rating} de 5 estrellas`}>{"★".repeat(review.rating)}</span>
                <span className="review-highlight">{review.highlight}</span>
                <p>{review.text}</p>
                <p>¿Volverías a contratar? {review.wouldRehire ? "Sí" : "No"}</p>
              </article> : <form className="thread-review-form" onSubmit={submitReview}>
                <h4>¿Cómo te fue con el trabajo?</h4>
                <fieldset className="review-rating-field">
                  <legend>Calificación general</legend>
                  <div className="review-rating-picker">{[1, 2, 3, 4, 5].map((rating) => <button type="button" key={rating} className={reviewForm.rating >= rating ? "selected" : ""} aria-label={`${rating} ${rating === 1 ? "estrella" : "estrellas"}`} aria-pressed={reviewForm.rating === rating} onClick={() => setReviewForm((current) => ({ ...current, rating }))}><Star size={22} fill={reviewForm.rating >= rating ? "currentColor" : "none"} /></button>)}</div>
                </fieldset>
                <label>¿Qué querés destacar?<select value={reviewForm.highlight} onChange={(event) => setReviewForm((current) => ({ ...current, highlight: event.target.value }))}>{REVIEW_ASPECTS.map((aspect) => <option key={aspect}>{aspect}</option>)}</select></label>
                <label>Contanos brevemente<textarea required rows="3" maxLength="500" value={reviewForm.text} onChange={(event) => setReviewForm((current) => ({ ...current, text: event.target.value }))} placeholder="¿Cómo fue la atención y el resultado?" /></label>
                <fieldset className="rehire-field">
                  <legend>¿Volverías a contratar a este profesional?</legend>
                  <label><input type="radio" name="would-rehire" value="yes" checked={reviewForm.wouldRehire === "yes"} onChange={(event) => setReviewForm((current) => ({ ...current, wouldRehire: event.target.value }))} />Sí</label>
                  <label><input type="radio" name="would-rehire" value="no" checked={reviewForm.wouldRehire === "no"} onChange={(event) => setReviewForm((current) => ({ ...current, wouldRehire: event.target.value }))} />No</label>
                </fieldset>
                <p className="form-note">Tu reseña se publica en el perfil una vez enviada.</p>
                <button className="request-submit" type="submit" disabled={savingReview}>{savingReview ? "Publicando..." : "Publicar reseña"} <Star size={14} /></button>
                {reviewNotice && <p className="portal-notice" role="status">{reviewNotice}</p>}
              </form>)}
            </>)}
          </div> : <form className="request-form" onSubmit={submitRequest}>
            <div className="request-fields">
              <label>Tu nombre<input required autoComplete="name" maxLength="80" placeholder="Ej. Ana Pérez" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
              <label>Teléfono o email<input required autoComplete="email" maxLength="120" placeholder="Ej. 376 4123456 o ana@correo.com" value={form.contact} onChange={(event) => setForm({ ...form, contact: event.target.value })} /></label>
            </div>
            <label>¿Qué trabajo necesitás?<textarea required rows="3" maxLength="500" placeholder="Por ejemplo: tengo una pérdida debajo de la pileta..." value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
            <div className="request-fields">
              <label>Barrio o zona<input required maxLength="100" placeholder="Ej. Villa Sarita" value={form.area} onChange={(event) => setForm({ ...form, area: event.target.value })} /></label>
              <label>¿Para cuándo?<select value={form.urgency} onChange={(event) => setForm({ ...form, urgency: event.target.value })}><option>Hoy / Urgente</option><option>Esta semana</option><option>Solo consultar presupuesto</option></select></label>
            </div>
            {threadNotice && <p className="portal-notice" role="alert">{threadNotice}</p>}
            <button className="request-submit" type="submit" disabled={savingRequest}>{savingRequest ? "Enviando..." : "Crear consulta"} <Send size={14} /></button>
            <p className="form-note">No hace falta registrarse. Guardamos un acceso secreto en este navegador para que puedas retomar la consulta.</p>
          </form>)}
        </section>
      </div>
    </section>
    {activePortfolioItem && <div className="portfolio-lightbox" onMouseDown={(event) => { if (event.target === event.currentTarget) setActivePortfolioIndex(null); }}>
      <section className="lightbox-dialog" role="dialog" aria-modal="true" aria-label={`Foto ampliada: ${activePortfolioItem.title}`}>
        <button className="lightbox-close" type="button" onClick={() => setActivePortfolioIndex(null)} aria-label="Cerrar foto ampliada" autoFocus><X size={20} /></button>
        {portfolioPhotos.length > 1 && <>
          <button className="lightbox-nav lightbox-previous" type="button" onClick={showPreviousPortfolioItem} aria-label="Foto anterior"><ChevronLeft size={22} /></button>
          <button className="lightbox-nav lightbox-next" type="button" onClick={showNextPortfolioItem} aria-label="Foto siguiente"><ChevronRight size={22} /></button>
        </>}
        <figure><img src={activePortfolioItem.image} alt={`${activePortfolioItem.label}: ${activePortfolioItem.title}`} /><figcaption>{activePortfolioItem.title} · {activePortfolioItem.label}</figcaption></figure>
        {portfolioPhotos.length > 1 && <span className="lightbox-counter">{activePortfolioIndex + 1} / {portfolioPhotos.length}</span>}
      </section>
    </div>}
  </div>;
}

function getProfileForm(worker) {
  return {
    fullName: `${worker.name} ${worker.surnameInitial || ""}`.trim(),
    contact: worker.contact || "",
    trade: worker.trade || "Plomero",
    location: worker.location || "",
    rate: worker.rate || 10000,
    specialty: worker.specialty || "",
    available: Boolean(worker.available),
    skills: (worker.skills || []).join(", "),
    visitPolicy: worker.visitPolicy || "",
    portfolio: (worker.portfolio || []).flatMap((project, index) => {
      const title = project.title || `Trabajo ${index + 1}`;
      const id = project.id || `portfolio-${index + 1}`;
      if (project.format === "before-after") {
        return [{
          id,
          title,
          format: "before-after",
          beforeImage: project.beforeImage || "",
          afterImage: project.afterImage || "",
        }];
      }

      const photos = project.images || (project.image ? [project.image] : []);
      return photos.map((image, photoIndex) => ({
        id: photos.length > 1 ? `${id}-${photoIndex + 1}` : id,
        title,
        format: "collection",
        image,
      }));
    }),
  };
}

function getEmptyProfileForm() {
  return {
    fullName: "",
    contact: "",
    trade: "Plomero",
    location: "",
    rate: 10000,
    specialty: "",
    available: true,
    skills: "",
    visitPolicy: "",
    portfolio: [],
  };
}

function profileFromForm(form, currentProfile) {
  const [name, ...surname] = form.fullName.trim().split(/\s+/);
  const { localMetricsBase, ...profile } = currentProfile;
  const profileBase = localMetricsBase
    ? { ...profile, ...localMetricsBase, rehireVotes: localMetricsBase.rehireVotes || profile.rehireVotes }
    : profile;
  return {
    ...profileBase,
    name,
    surnameInitial: surname.join(" "),
    contact: form.contact.trim(),
    trade: form.trade,
    location: form.location.trim(),
    rate: Number(form.rate),
    specialty: form.specialty.trim(),
    available: form.available,
    skills: form.skills.split(",").map((skill) => skill.trim()).filter(Boolean),
    visitPolicy: form.visitPolicy.trim(),
    portfolio: form.portfolio.map((project, index) => ({
      id: project.id,
      title: project.title.trim() || `Trabajo ${index + 1}`,
      format: project.format,
      ...(project.format === "before-after"
        ? { beforeImage: project.beforeImage, afterImage: project.afterImage }
        : { image: project.image }),
    })),
    portfolioSource: form.portfolio.length ? "professional" : "none",
    metricsSource: profileBase.metricsSource || "demo",
    initials: name.slice(0, 1).toUpperCase() + (surname[0]?.slice(0, 1).toUpperCase() || ""),
  };
}

async function preparePortfolioImage(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No se pudo preparar la imagen.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.78);
  } finally {
    bitmap.close();
  }
}

function PortfolioEditor({ portfolio, portfolioMode, setPortfolioMode, onImage, onAddBeforeAfter, onUpdateProject, onRemoveProject }) {
  return <section className="portfolio-upload">
    <div>
      <h3 className="portfolio-upload-title">Trabajos realizados <span>(opcional)</span></h3>
      <p className="form-note">¿Cómo querés mostrar tus fotos?</p>
    </div>
    <div className="portfolio-mode-options">
      <button type="button" className={`portfolio-mode-option ${portfolioMode === "collection" ? "selected" : ""}`} aria-pressed={portfolioMode === "collection"} onClick={() => setPortfolioMode("collection")}>
        <strong>Recopilación de trabajos</strong>
        <span>Subí fotos de tus trabajos o del resultado, una por una.</span>
      </button>
      <button type="button" className={`portfolio-mode-option ${portfolioMode === "before-after" ? "selected" : ""}`} aria-pressed={portfolioMode === "before-after"} onClick={() => setPortfolioMode("before-after")}>
        <strong>Antes y después</strong>
        <span>Mostrá cómo estaba y cómo quedó el mismo trabajo.</span>
      </button>
    </div>

    {portfolioMode === "collection" && <label className="portfolio-upload-button">
      <input className="portfolio-native-file" type="file" accept="image/*" onChange={(event) => onImage(event)} aria-label="Elegir foto de trabajo" />
      <Plus size={18} />Agregar foto de trabajo
    </label>}
    {portfolioMode === "before-after" && <button className="portfolio-upload-button" type="button" onClick={onAddBeforeAfter}><Plus size={18} />Agregar trabajo antes y después</button>}

    {portfolio.length > 0 && !portfolioMode && <p className="portfolio-existing-note form-note">Ya tenés {portfolio.length} {portfolio.length === 1 ? "trabajo guardado" : "trabajos guardados"}. Elegí una opción para verlos o sumar más.</p>}
    {portfolio.length > 0 && portfolioMode && <div className="portfolio-upload-list">
      {portfolio.map((project) => <article className={`portfolio-upload-item ${project.format === "before-after" ? "comparison" : "collection"}`} key={project.id}>
        <label className="portfolio-title-field">Título (opcional)<input maxLength="80" value={project.title} onChange={(event) => onUpdateProject(project.id, { title: event.target.value })} placeholder="Ej. Baño renovado" /></label>
        {project.format === "before-after" ? <div className="portfolio-pair">
          {[["beforeImage", "Antes"], ["afterImage", "Después"]].map(([field, label]) => <div className="portfolio-photo-slot" key={field}>
            <strong>Foto del “{label}”</strong>
            {project[field] ? <img src={project[field]} alt={`Vista previa de la foto del ${label.toLowerCase()}`} /> : <div className="portfolio-photo-empty">Todavía no elegiste la foto</div>}
            <div className="portfolio-photo-actions">
              <label className="portfolio-photo-button">
                <input className="portfolio-native-file" type="file" accept="image/*" onChange={(event) => onImage(event, project.id, field)} aria-label={`Elegir foto del ${label}`} />
                {project[field] ? "Cambiar foto" : `Elegir foto del ${label}`}
              </label>
              {project[field] && <button type="button" onClick={() => onUpdateProject(project.id, { [field]: "" })}>Quitar</button>}
            </div>
          </div>)}
        </div> : <div className="portfolio-collection-photo">
          <img src={project.image} alt={project.title ? `Vista previa: ${project.title}` : "Vista previa de foto de trabajo"} />
          <div className="portfolio-photo-actions">
            <label className="portfolio-photo-button">
              <input className="portfolio-native-file" type="file" accept="image/*" onChange={(event) => onImage(event, project.id)} aria-label="Cambiar foto de trabajo" />
              Cambiar foto
            </label>
            <button type="button" onClick={() => onRemoveProject(project.id)}>Quitar</button>
          </div>
        </div>}
        {project.format === "before-after" && <button className="portfolio-remove-project" type="button" onClick={() => onRemoveProject(project.id)}>Quitar este trabajo</button>}
      </article>)}
    </div>}
  </section>;
}

function ProfessionalPortal({ initialMode, onClose, allWorkers, professionalProfiles, setProfessionalProfiles, localReviews, setLocalReviews }) {
  const [mode, setMode] = useState(initialMode);
  const [authenticatedOwnerId, setAuthenticatedOwnerId] = useState(null);
  const [authenticatedProfileId, setAuthenticatedProfileId] = useState(null);
  const [authenticatedRole, setAuthenticatedRole] = useState(null);
  const [accessContact, setAccessContact] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [registrationEmail, setRegistrationEmail] = useState("");
  const [registrationCode, setRegistrationCode] = useState("");
  const [registrationCodeConfirmation, setRegistrationCodeConfirmation] = useState("");
  const [saving, setSaving] = useState(false);
  const selectedWorker = mode === "dashboard"
    ? allWorkers.find((worker) => worker.id === authenticatedProfileId && worker.ownerId === authenticatedOwnerId)
    : null;
  const [form, setForm] = useState(() => initialMode === "offer" ? getEmptyProfileForm() : getProfileForm(selectedWorker || {}));
  const [inquiries, setInquiries] = useState([]);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [reviewReplyDrafts, setReviewReplyDrafts] = useState({});
  const [notice, setNotice] = useState("");
  const [portfolioMode, setPortfolioMode] = useState(null);

  React.useEffect(() => {
    if (mode !== "offer" && selectedWorker) setForm(getProfileForm(selectedWorker));
  }, [selectedWorker?.id, mode]);

  React.useEffect(() => {
    let active = true;
    if (!selectedWorker) {
      setInquiries([]);
      return () => { active = false; };
    }
    const refresh = () => loadInquiriesForWorker(selectedWorker.id, authenticatedOwnerId).then((rows) => {
      if (active) setInquiries(rows);
    }).catch((error) => {
      if (active) setNotice(error instanceof Error ? error.message : "No se pudieron cargar las consultas.");
    });
    refresh();
    const refreshTimer = window.setInterval(refresh, 10000);
    return () => { active = false; window.clearInterval(refreshTimer); };
  }, [selectedWorker?.id, authenticatedOwnerId]);

  React.useEffect(() => {
    if (mode !== "management" || authenticatedRole !== "moderator") return;
    let active = true;
    loadModerationProfiles().then((rows) => {
      if (active) setProfessionalProfiles(rows);
    }).catch((error) => {
      if (active) setNotice(error instanceof Error ? error.message : "No se pudieron cargar los perfiles para revisión.");
    });
    return () => { active = false; };
  }, [mode, authenticatedRole, setProfessionalProfiles]);

  const refreshProfiles = (profile) => {
    setProfessionalProfiles((current) => [...current.filter((item) => item.id !== profile.id), profile]);
  };
  const handleCreateProfile = async (event) => {
    event.preventDefault();
    if (registrationCode !== registrationCodeConfirmation) {
      setNotice("Las contraseñas no coinciden.");
      return;
    }
    setSaving(true);
    try {
      const newProfile = await createProfessionalProfile(profileFromForm(form, {
        serviceCategory: "trade",
        reviews: 0,
        rating: 0,
        rehireRate: 0,
        verification: { identityConfirmed: false, tradeEvidence: false },
        verified: false,
        metricsSource: "none",
        portfolioSource: form.portfolio.length ? "professional" : "none",
        contact: form.contact || "",
      }), registrationCode, registrationEmail);
      if (newProfile.pendingConfirmation) {
        setNotice("La cuenta y el perfil quedaron creados. Confirmá el email que te enviamos y después iniciá sesión para continuar.");
        setMode("login");
        setRegistrationCode("");
        setRegistrationCodeConfirmation("");
        return;
      }
      refreshProfiles(newProfile);
      setAuthenticatedOwnerId(newProfile.ownerId);
      setAuthenticatedProfileId(newProfile.id);
      setMode("dashboard");
      setAuthenticatedRole(null);
      setRegistrationCode("");
      setRegistrationCodeConfirmation("");
      setNotice("Perfil enviado a revisión. No aparecerá en el catálogo hasta que un moderador lo publique.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "No se pudo crear el perfil.");
    } finally {
      setSaving(false);
    }
  };
  const handleLogin = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const result = await authenticateProfessional(accessContact, accessCode);
      const profile = result.profile;
      setAuthenticatedRole(result.role);
      if (result.role === "moderator") {
        setAuthenticatedOwnerId(null);
        setAuthenticatedProfileId(null);
        setProfessionalProfiles(await loadModerationProfiles());
        setMode("management");
        setNotice("");
        setAccessCode("");
        return;
      }
      if (!profile) throw new Error("La cuenta no tiene un perfil profesional asociado.");
      refreshProfiles(profile);
      setAuthenticatedOwnerId(profile.ownerId);
      setAuthenticatedProfileId(profile.id);
      setMode("dashboard");
      setNotice("");
      setAccessCode("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "No se pudo iniciar sesión.");
    } finally {
      setSaving(false);
    }
  };
  const handleLogout = async () => {
    setSaving(true);
    try {
      await signOutProfessional();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "No se pudo cerrar la sesión.");
      setSaving(false);
      return;
    }
    setAuthenticatedOwnerId(null);
    setAuthenticatedProfileId(null);
    setAuthenticatedRole(null);
    setAccessCode("");
    setMode("login");
    setSaving(false);
  };
  const handleSaveProfile = async (event) => {
    event.preventDefault();
    if (!selectedWorker) return;
    const incompleteComparison = form.portfolio.some((project) => project.format === "before-after" && (!project.beforeImage || !project.afterImage));
    if (incompleteComparison) {
      setNotice("Completá las fotos del antes y del después, o quitá ese trabajo antes de guardar.");
      return;
    }
    setSaving(true);
    try {
      const savedProfile = await updateProfessionalProfile(
        selectedWorker.id,
        authenticatedOwnerId,
        profileFromForm(form, selectedWorker),
      );
      refreshProfiles(savedProfile);
      setNotice(savedProfile.profileStatus === "pending_review"
        ? "Cambios guardados. El perfil vuelve a revisión antes de publicarse."
        : "Cambios guardados.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "No se pudieron guardar los cambios.");
    } finally {
      setSaving(false);
    }
  };
  const handleModerateProfile = async (profileId, changes) => {
    setSaving(true);
    try {
      const profile = await moderateProfessionalProfile(profileId, changes);
      refreshProfiles(profile);
      setNotice("Revisión del perfil guardada.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "No se pudo actualizar la revisión.");
    } finally {
      setSaving(false);
    }
  };
  const sendProfessionalReply = async (event, inquiry, quickReply) => {
    event?.preventDefault();
    const text = (quickReply || replyDrafts[inquiry.id] || "").trim();
    if (!text) return;
    setSaving(true);
    try {
      const updatedInquiry = await addInquiryMessage(inquiry.id, {
        senderRole: "professional",
        senderName: selectedWorker.name,
        text,
        ownerId: authenticatedOwnerId,
      });
      setInquiries((current) => current.map((item) => item.id === updatedInquiry.id ? updatedInquiry : item));
      setReplyDrafts((current) => ({ ...current, [inquiry.id]: "" }));
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "No se pudo enviar el mensaje.");
    } finally {
      setSaving(false);
    }
  };
  const handleInquiryAction = async (inquiry, action) => {
    setSaving(true);
    try {
      const updatedInquiry = action === "accept"
        ? await acceptInquiry(inquiry.id, authenticatedOwnerId)
        : action === "confirm"
          ? await confirmInquiryCompletion(inquiry.id, "professional")
          : action === "object"
            ? await objectInquiryCompletion(inquiry.id, "professional")
            : await updateInquiryStatus(inquiry.id, action, "professional");
      setInquiries((current) => current.map((item) => item.id === updatedInquiry.id ? updatedInquiry : item));
      setNotice(action === "accept"
        ? "Solicitud aceptada. Ya pueden coordinarse en el hilo."
        : action === "cancelled" && inquiry.status === "pending_acceptance"
          ? "Solicitud rechazada. No se abrió el hilo de conversación."
          : action === "completed"
        ? "Marcaste este trabajo como finalizado. El cliente ya puede confirmarlo y dejar una reseña."
        : action === "cancelled"
          ? "La consulta quedó cerrada como “No se concretó”."
          : action === "object"
            ? "La finalización quedó objetada; pueden seguir conversando para aclarar lo pendiente."
            : action === "confirm"
              ? "Confirmaste que el trabajo se realizó."
              : "");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "No se pudo actualizar la consulta.");
    } finally {
      setSaving(false);
    }
  };
  const sendReviewResponse = async (event, review) => {
    event.preventDefault();
    const text = (reviewReplyDrafts[review.id] || "").trim();
    if (!selectedWorker || !text) return;
    setSaving(true);
    try {
      const updatedReview = await addReviewResponse(review.id, selectedWorker.id, text, authenticatedOwnerId);
      setLocalReviews((current) => current.map((item) => item.id === updatedReview.id ? updatedReview : item));
      setReviewReplyDrafts((current) => ({ ...current, [review.id]: "" }));
      setNotice("Respuesta pública guardada.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "No se pudo guardar la respuesta.");
    } finally {
      setSaving(false);
    }
  };
  const updateForm = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const addPortfolioProject = (project) => setForm((current) => ({
    ...current,
    portfolio: [...current.portfolio, project],
  }));
  const updatePortfolioProject = (projectId, changes) => setForm((current) => ({
    ...current,
    portfolio: current.portfolio.map((project) => project.id === projectId ? { ...project, ...changes } : project),
  }));
  const removePortfolioProject = (projectId) => setForm((current) => ({
    ...current,
    portfolio: current.portfolio.filter((project) => project.id !== projectId),
  }));
  const createPortfolioId = () => `portfolio-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const handlePortfolioImage = async (event, projectId, imageField = "image") => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    try {
      const image = await preparePortfolioImage(file);
      if (projectId) {
        updatePortfolioProject(projectId, { [imageField]: image });
      } else {
        addPortfolioProject({
          id: createPortfolioId(),
          title: `Trabajo ${form.portfolio.length + 1}`,
          format: "collection",
          image,
        });
      }
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? `No se pudo cargar la foto: ${error.message}` : "No se pudo cargar la foto.");
    }
  };
  const addBeforeAfterProject = () => addPortfolioProject({
    id: createPortfolioId(),
    title: `Trabajo ${form.portfolio.length + 1}`,
    format: "before-after",
    beforeImage: "",
    afterImage: "",
  });

  return <div className="detail-overlay professional-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="detail-panel professional-panel" role="dialog" aria-modal="true" aria-labelledby="professional-title">
      <button type="button" className="detail-close" onClick={onClose} aria-label="Cerrar panel"><X size={19} /></button>
      <div className="detail-scroll">
        <button type="button" className="detail-back" onClick={onClose}><ArrowLeft size={15} />Volver al catálogo</button>
        <span className="section-kicker">ESPACIO PROFESIONAL</span>
        <h2 className="portal-title" id="professional-title">{mode === "offer" ? "Ofrecé tus servicios" : mode === "login" ? "Ingresar como profesional" : mode === "management" ? "Gestión de perfiles" : "Mi perfil y consultas"}</h2>
        <p className="portal-demo-note">Las cuentas y los datos de Contactar se administran de forma segura con Supabase.</p>
        {mode !== "dashboard" && <div className="portal-tabs">
          <button type="button" className={mode === "offer" ? "active" : ""} onClick={() => { setNotice(""); setForm(getEmptyProfileForm()); setPortfolioMode(null); setRegistrationEmail(""); setRegistrationCode(""); setRegistrationCodeConfirmation(""); setMode("offer"); }}>Crear perfil</button>
          <button type="button" className={mode === "login" ? "active" : ""} onClick={() => { setNotice(""); setMode("login"); }}>Ingresar</button>
          {authenticatedRole === "moderator" && <button type="button" className={mode === "management" ? "active" : ""} onClick={() => { setNotice(""); setMode("management"); }}>Moderación</button>}
        </div>}
        {(mode === "dashboard" || mode === "management") && <div className="portal-session"><span>{mode === "dashboard" ? `Sesión del perfil: ${selectedWorker?.name || "profesional"}` : "Sesión de moderación"}</span><button type="button" disabled={saving} onClick={handleLogout}>Cerrar sesión</button></div>}
        {mode === "login" && <form className="portal-login" onSubmit={handleLogin}>
          <label htmlFor="professional-contact">Email de la cuenta</label>
          <input id="professional-contact" type="email" autoComplete="username" required maxLength="120" value={accessContact} onChange={(event) => setAccessContact(event.target.value)} placeholder="Ej. ana@correo.com" />
          <label htmlFor="professional-access-code">Contraseña</label>
          <input id="professional-access-code" type="password" autoComplete="current-password" required minLength="8" maxLength="128" value={accessCode} onChange={(event) => setAccessCode(event.target.value)} />
          <button className="request-submit" type="submit" disabled={saving}>{saving ? "Ingresando..." : "Ingresar a mi perfil"}</button>
          <p className="form-note">Ingresá con tu email y contraseña de Supabase Auth.</p>
          {notice && <p className="portal-notice" role="alert">{notice}</p>}
        </form>}
        {mode === "management" && authenticatedRole === "moderator" && <section className="inbox-section profile-management">
          <p className="management-warning">La moderación está protegida por el rol <code>app_metadata.role = "moderator"</code>. La asignación se realiza desde el SQL Editor de Supabase.</p>
          {professionalProfiles.length === 0 ? <p className="portfolio-empty">Todavía no hay perfiles para revisar.</p> : professionalProfiles.map((profile) => <article className="managed-profile" key={profile.id}>
            <div className="inbox-heading"><div><strong>{profile.name} {profile.surnameInitial || ""}</strong><span>{profile.trade} · {profile.location}</span></div><span className={`profile-status status-${profile.profileStatus}`}>{profileStatusLabels[profile.profileStatus]}</span></div>
            <p className="management-contact">Contacto para revisión: <strong>{profile.contact || "No informado"}</strong></p>
            <label>Estado de publicación<select disabled={saving} value={profile.profileStatus} onChange={(event) => handleModerateProfile(profile.id, { profileStatus: event.target.value })}>
              {PROFILE_STATUSES.map((status) => <option key={status} value={status}>{profileStatusLabels[status]}</option>)}
            </select></label>
            <div className="management-verification">
              <label><input type="checkbox" disabled={saving} checked={Boolean(profile.verification?.identityConfirmed)} onChange={(event) => handleModerateProfile(profile.id, { identityConfirmed: event.target.checked })} />Identidad revisada</label>
              <label><input type="checkbox" disabled={saving} checked={Boolean(profile.verification?.tradeEvidence)} onChange={(event) => handleModerateProfile(profile.id, { tradeEvidence: event.target.checked })} />Oficio revisado</label>
            </div>
          </article>)}
          {notice && <p className="portal-notice" role="status">{notice}</p>}
        </section>}
        {(mode === "offer" || mode === "dashboard") && <form className="request-form portal-form" onSubmit={mode === "offer" ? handleCreateProfile : handleSaveProfile}>
          <div className="request-fields">
            <label>Nombre y apellido<input required maxLength="100" value={form.fullName} onChange={(event) => updateForm("fullName", event.target.value)} placeholder="Ej. Ana Pérez" /></label>
            <label>Oficio<select required value={form.trade} onChange={(event) => updateForm("trade", event.target.value)}><option>Plomero</option><option>Plomera</option><option>Electricista</option><option>Pintor</option><option>Pintora</option><option>Carpintero</option><option>Carpintera</option></select></label>
          </div>
            <label>Teléfono o email de contacto<input required maxLength="120" value={form.contact} onChange={(event) => updateForm("contact", event.target.value)} placeholder="Ej. 376 4123456 o ana@correo.com" /></label>
          {mode === "offer" && <label>Email para ingresar a tu cuenta<input type="email" autoComplete="email" required maxLength="120" value={registrationEmail} onChange={(event) => setRegistrationEmail(event.target.value)} placeholder="Ej. ana@correo.com" /></label>}
          <div className="request-fields">
            <label>Localidad<input required maxLength="80" value={form.location} onChange={(event) => updateForm("location", event.target.value)} placeholder="Posadas, Misiones" /></label>
            <label>Tarifa de referencia por hora<input required type="number" min="500" step="500" value={form.rate} onChange={(event) => updateForm("rate", event.target.value)} /></label>
          </div>
          <label>Especialidad principal o descripción breve<input required minLength="8" maxLength="100" value={form.specialty} onChange={(event) => updateForm("specialty", event.target.value)} placeholder="Ej. Instalaciones domiciliarias y reparación de tableros" /></label>
          <label>Habilidades concretas (separadas por coma)<input maxLength="300" value={form.skills} onChange={(event) => updateForm("skills", event.target.value)} placeholder="Ej. Pérdidas, griferías, termotanques" />{mode === "offer" && <span className="form-note">Agregá al menos una habilidad concreta o una foto de un trabajo realizado.</span>}</label>
          {mode === "dashboard" && <>
            <label>Política de visita<textarea rows="2" maxLength="300" value={form.visitPolicy} onChange={(event) => updateForm("visitPolicy", event.target.value)} placeholder="Aclarale al cliente si cobrás diagnóstico o visita." /></label>
            <label className="availability-toggle"><input type="checkbox" checked={form.available} onChange={(event) => updateForm("available", event.target.checked)} />Estoy disponible para nuevos trabajos</label>
          </>}
          <PortfolioEditor
            portfolio={form.portfolio}
            portfolioMode={portfolioMode}
            setPortfolioMode={setPortfolioMode}
            onImage={handlePortfolioImage}
            onAddBeforeAfter={addBeforeAfterProject}
            onUpdateProject={updatePortfolioProject}
            onRemoveProject={removePortfolioProject}
          />
          {mode === "offer" && <>
            <label>Contraseña (mínimo 8 caracteres)<input type="password" autoComplete="new-password" required minLength="8" maxLength="128" value={registrationCode} onChange={(event) => setRegistrationCode(event.target.value)} /></label>
            <label>Repetí la contraseña<input type="password" autoComplete="new-password" required minLength="8" maxLength="128" value={registrationCodeConfirmation} onChange={(event) => setRegistrationCodeConfirmation(event.target.value)} /></label>
            <p className="form-note">Te enviaremos un email de confirmación si esa opción está habilitada en Supabase.</p>
          </>}
          {mode === "dashboard" && <div className="subscription-card">
            <span>Estado de publicación</span>
            <strong>{profileStatusLabels[selectedWorker?.profileStatus] || "Pendiente de revisión"}</strong>
            <p>{selectedWorker?.profileStatus === "published"
              ? "El equipo publicó este perfil. La identidad y el oficio se verifican por separado."
              : "El perfil no aparece en el catálogo hasta que un moderador lo publique."}
              <br />Identidad: {selectedWorker?.verification?.identityConfirmed ? "revisada" : "pendiente"} · Oficio: {selectedWorker?.verification?.tradeEvidence ? "revisado" : "pendiente"}.
              <br />Suscripción: {selectedWorker?.subscription?.status || "sin estado"}. El catálogo solo la muestra con suscripción de prueba o activa.
            </p>
          </div>}
          <button className="request-submit" type="submit" disabled={saving}>{saving ? "Guardando..." : mode === "offer" ? "Crear perfil" : "Guardar cambios"} <Check size={14} /></button>
          {notice && <p className="portal-notice" role="status">{notice}</p>}
        </form>}
        {mode === "dashboard" && <section className="inbox-section">
          <h3>Consultas recibidas <span>{inquiries.length}</span></h3>
          {inquiries.length === 0 ? <p className="portfolio-empty">Todavía no hay consultas para este perfil.</p> : inquiries.map((inquiry) => {
            const review = localReviews.find((item) => item.inquiryId === inquiry.id);
            const canReply = inquiry.status === "in_progress" && Boolean(inquiry.acceptedAt);
            return <article className="inbox-card" key={inquiry.id}>
              <div className="inbox-heading">
                <div><strong>{inquiry.client?.name || "Cliente"}</strong><span>Contacto: {inquiry.client?.contact || "Sin contacto"}</span></div>
                <InquiryStatusBadge status={inquiry.status} />
              </div>
              <div className="inquiry-details">
                <p><strong>Zona:</strong> {inquiry.area || "Sin especificar"} <span>·</span> <strong>Disponibilidad:</strong> {inquiry.urgency || "Sin especificar"}</p>
                <p>{inquiry.description}</p>
              </div>
              {hasAcceptedInquiry(inquiry) ? <div className="thread-messages">{inquiry.messages?.length ? inquiry.messages.map((message) => <article className={`thread-message ${message.senderRole === "professional" ? "from-professional" : "from-client"}`} key={message.id}>
                <strong>{message.senderRole === "professional" ? "Vos · profesional" : `${message.senderName || inquiry.client?.name || "Cliente"} · cliente`}</strong>
                <p>{message.text}</p>
              </article>) : <p className="thread-empty">Solicitud aceptada. Todavía no hay mensajes en el hilo.</p>}</div>
                : inquiry.status === "pending_acceptance" && <p className="pending-request-note">El hilo se habilitará solo si aceptás esta solicitud.</p>}
              {completionObjectionMessage(inquiry, "professional") && <p className="completion-pending-note">{completionObjectionMessage(inquiry, "professional")}</p>}
              <InquiryLifecycleControls inquiry={inquiry} actor="professional" onAction={(action) => handleInquiryAction(inquiry, action)} busy={saving} />
              {canReply ? <>
                <div className="quick-replies">
                  <span>Respuestas rápidas</span>
                  {quickReplies.map((message) => <button type="button" key={message} onClick={(event) => sendProfessionalReply(event, inquiry, message)}>{message}</button>)}
                </div>
                <form className="thread-reply" onSubmit={(event) => sendProfessionalReply(event, inquiry)}>
                  <label htmlFor={`reply-${inquiry.id}`}>Responder en el hilo</label>
                  <textarea id={`reply-${inquiry.id}`} rows="2" maxLength="500" value={replyDrafts[inquiry.id] || ""} onChange={(event) => setReplyDrafts((current) => ({ ...current, [inquiry.id]: event.target.value }))} placeholder="Escribí una respuesta para el cliente..." />
                  <button className="request-submit" type="submit" disabled={!(replyDrafts[inquiry.id] || "").trim() || saving}>{saving ? "Enviando..." : "Responder"} <Send size={14} /></button>
                </form>
              </> : hasAcceptedInquiry(inquiry) && <p className="thread-closed-note">No se pueden enviar más mensajes en esta consulta.</p>}
              {review && <article className="public-review">
                <div className="review-top"><strong>Reseña de {review.author}</strong><span>{new Date(review.createdAt).toLocaleDateString("es-AR")}</span></div>
                <div className="review-stars" aria-label={`${review.rating} de 5 estrellas`}>{"★".repeat(review.rating)}</div>
                <span className="review-highlight">{review.highlight}</span>
                <p>{review.text}</p>
                <p>¿Volvería a contratar? {review.wouldRehire ? "Sí" : "No"}</p>
                {review.workerResponse && <div className="review-response"><strong>Tu respuesta pública</strong><p>{review.workerResponse}</p></div>}
                <form className="thread-reply" onSubmit={(event) => sendReviewResponse(event, review)}>
                  <label htmlFor={`review-response-${review.id}`}>{review.workerResponse ? "Editar respuesta pública" : "Responder públicamente"}</label>
                  <textarea id={`review-response-${review.id}`} rows="2" maxLength="500" value={reviewReplyDrafts[review.id] ?? review.workerResponse ?? ""} onChange={(event) => setReviewReplyDrafts((current) => ({ ...current, [review.id]: event.target.value }))} placeholder="Agradecé o respondé brevemente a la opinión..." />
                  <button className="request-submit" type="submit" disabled={!(reviewReplyDrafts[review.id] ?? review.workerResponse ?? "").trim() || saving}>{saving ? "Guardando..." : review.workerResponse ? "Actualizar respuesta" : "Publicar respuesta"}</button>
                </form>
              </article>}
            </article>;
          })}
          {notice && <p className="portal-notice" role="status">{notice}</p>}
          <p className="form-note">Las consultas, mensajes y reseñas se guardan de forma segura en Supabase.</p>
        </section>}
      </div>
    </section>
  </div>;
}

export default function App() {
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem("contactar-theme") || "light"; } catch { return "light"; } });
  React.useEffect(() => { document.documentElement.dataset.theme = theme; try { localStorage.setItem("contactar-theme", theme); } catch {} }, [theme]);
  const [selectedWorkerId, setSelectedWorkerId] = useState(null);
  const [professionalProfiles, setProfessionalProfiles] = useState([]);
  const [localReviews, setLocalReviews] = useState([]);
  const [catalogNotice, setCatalogNotice] = useState("");
  const [professionalMode, setProfessionalMode] = useState(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("recommended");
  const [sortOpen, setSortOpen] = useState(false);
  const [notice, setNotice] = useState(false);
  const [selectedTrades, setSelectedTrades] = useState([]);
  const [location, setLocation] = useState("");
  const [maxRate, setMaxRate] = useState(30000);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  React.useEffect(() => {
    let active = true;
    loadProfessionalProfiles().then((profiles) => {
      if (active) setProfessionalProfiles(profiles);
    }).catch((error) => {
      if (active) setCatalogNotice(error instanceof Error ? error.message : "No se pudieron cargar los perfiles reales.");
    });
    loadReviews().then((reviews) => {
      if (active) setLocalReviews(reviews);
    }).catch((error) => {
      if (active) setCatalogNotice(error instanceof Error ? error.message : "No se pudieron cargar las reseñas.");
    });
    return () => { active = false; };
  }, []);
  const sortLabels = { recommended: "Recomendados", "price-asc": "Menor precio", "price-desc": "Mayor precio", rating: "Mejor rating" };
  const savedProfileIds = new Set(professionalProfiles.map((profile) => profile.id));
  const allWorkers = [...workers.filter((worker) => !savedProfileIds.has(worker.id)), ...professionalProfiles]
    .map((worker) => withLocalReviews(worker, localReviews));
  const selectedWorker = allWorkers.find((worker) => worker.id === selectedWorkerId) || null;
  const activeFilterCount = selectedTrades.length + (location ? 1 : 0) + (maxRate < 30000 ? 1 : 0) + (availableOnly ? 1 : 0);
  const clearFilters = () => { setSelectedTrades([]); setLocation(""); setMaxRate(30000); setAvailableOnly(false); };
  const filteredWorkers = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("es-AR");
    const matching = allWorkers.filter((worker) => {
      if (worker.profileStatus !== "published" || !["trial", "active"].includes(worker.subscription?.status)) return false;
      const matchesText = !term || [worker.trade, worker.name, worker.location, worker.specialty].some((value) => value.toLocaleLowerCase("es-AR").includes(term));
      const matchesTrade = !selectedTrades.length || selectedTrades.some((trade) => tradeMatches[trade].some((match) => worker.trade.toLocaleLowerCase("es-AR").includes(match)));
      const matchesLocation = !location || worker.location.toLocaleLowerCase("es-AR").startsWith(location.toLocaleLowerCase("es-AR"));
      return matchesText && matchesTrade && matchesLocation && worker.rate <= maxRate && (!availableOnly || worker.available);
    });
    if (sort === "price-asc") return [...matching].sort((a, b) => a.rate - b.rate);
    if (sort === "price-desc") return [...matching].sort((a, b) => b.rate - a.rate);
    if (sort === "rating") return [...matching].sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);
    return [...matching].sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);
  }, [query, selectedTrades, location, maxRate, availableOnly, sort, professionalProfiles, localReviews]);
  const selectTradeChip = (trade) => setSelectedTrades((current) => current.includes(trade) ? current.filter((item) => item !== trade) : [...current, trade]);

  return <div className="app-shell">
    <header className="site-header"><a className="brand" href="#inicio" aria-label="Contactar, inicio"><BrandMark /><span>Contactar</span></a>
      <div className="header-actions"><button type="button" className="offer-services" onClick={() => setProfessionalMode("offer")}><Wrench size={15} /><span>Ofrecer mis servicios</span></button><button type="button" className="theme-toggle" aria-label={theme === "light" ? "Activar modo noche" : "Activar modo día"} title={theme === "light" ? "Activar modo noche" : "Activar modo día"} onClick={() => setTheme(theme === "light" ? "dark" : "light")}>{theme === "light" ? <Moon size={17} /> : <Sun size={17} />}<span>{theme === "light" ? "Noche" : "Día"}</span></button><button type="button" className={`icon-button ${notice ? "active" : ""}`} aria-label="Notificaciones" onClick={() => setNotice(!notice)}><Bell size={19} strokeWidth={1.7} /><i /></button><button type="button" className="profile-button" aria-label="Ingresar" onClick={() => setProfessionalMode("login")}><UserRound size={17} strokeWidth={1.7} /><span>Ingresar</span></button></div>
    </header>
    <main id="inicio">
      <section className="hero"><div className="eyebrow"><span className="eyebrow-mark"><Wrench size={13} /></span>Oficios locales, cerca tuyo</div>
        <h1>Encontrá a la persona<br className="desktop-break" /> indicada para tu hogar.</h1><p className="hero-description">Explorá profesionales publicados, compará tarifas y conocé cómo funciona el catálogo.</p>
        <div className="search-box"><Search size={19} strokeWidth={1.8} /><input aria-label="Buscar profesionales" type="search" placeholder="Plomero, pintor, electricista, etc." value={query} onChange={(event) => setQuery(event.target.value)} />{query && <button type="button" className="search-clear" aria-label="Borrar búsqueda" title="Borrar búsqueda" onClick={() => setQuery("")}><X size={16} /></button>}</div>
        <div className="controls-row"><button className="filter-button" type="button" onClick={() => setMobileFiltersOpen(true)}><SlidersHorizontal size={16} />Filtrar{activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>}</button>
          <div className="sort-wrap"><button className={`sort-button ${sortOpen ? "open" : ""}`} type="button" aria-expanded={sortOpen} onClick={() => setSortOpen(!sortOpen)}><span>Ordenar por</span><strong>{sortLabels[sort]}</strong><ChevronDown size={15} /></button>{sortOpen && <div className="sort-menu" role="menu">{Object.entries(sortLabels).map(([value, label]) => <button type="button" role="menuitem" key={value} onClick={() => { setSort(value); setSortOpen(false); }}>{label}{sort === value && <Check size={14} />}</button>)}</div>}</div><span className="results-note">{filteredWorkers.length} profesionales</span>
        </div>
        <nav className="quick-trades" aria-label="Rubros frecuentes">{trades.map((trade) => <button type="button" key={trade} className={selectedTrades.includes(trade) ? "selected" : ""} onClick={() => selectTradeChip(trade)}>{trade}</button>)}</nav>
      </section>
      <section className="catalog-layout" aria-label="Catálogo de profesionales">
        <FilterSidebar selectedTrades={selectedTrades} setSelectedTrades={setSelectedTrades} location={location} setLocation={setLocation} maxRate={maxRate} setMaxRate={setMaxRate} availableOnly={availableOnly} setAvailableOnly={setAvailableOnly} clearFilters={clearFilters} activeCount={activeFilterCount} mobileOpen={mobileFiltersOpen} closeMobile={() => setMobileFiltersOpen(false)} />
        <div className="results-section"><div className="section-heading"><div><span className="section-kicker">CERCA DE VOS</span><h2>Encontrá tu profesional</h2></div><span className="location-pill"><MapPin size={14} />{location || "Posadas, Misiones"}<ChevronDown size={13} /></span></div>
          {filteredWorkers.length ? <div className="worker-grid">{filteredWorkers.map((worker) => <WorkerCard key={worker.id} worker={{ ...worker, onSelect: setSelectedWorkerId }} />)}</div> : <div className="empty-state"><div className="empty-icon"><Search size={22} /></div><h3>No encontramos profesionales</h3><p>Probá con otros filtros, oficio o localidad.</p><button type="button" onClick={() => { setQuery(""); clearFilters(); }}>Limpiar búsqueda y filtros</button></div>}
          <div className="trust-note"><span className="trust-check"><Check size={13} /></span>Perfiles de ejemplo y profesionales reales publicados en Contactar.</div>
          {catalogNotice && <p className="portal-notice" role="status">{catalogNotice} Se mantienen visibles los perfiles de ejemplo.</p>}
        </div>
        <WorkerInfoAside onOffer={() => setProfessionalMode("offer")} />
      </section>
    </main>
    {notice && <div className="toast" role="status">Por ahora no tenés notificaciones nuevas.</div>}
    {selectedWorker && <WorkerDetail worker={selectedWorker} onClose={() => setSelectedWorkerId(null)} localReviews={localReviews} setLocalReviews={setLocalReviews} />}
    {professionalMode && <ProfessionalPortal key={professionalMode} initialMode={professionalMode} onClose={() => setProfessionalMode(null)} allWorkers={allWorkers} professionalProfiles={professionalProfiles} setProfessionalProfiles={setProfessionalProfiles} localReviews={localReviews} setLocalReviews={setLocalReviews} />}
    <footer className="site-footer"><span>© {new Date().getFullYear()} Contactar</span><span>Hecho para conectar oficios con hogares.</span></footer>
  </div>;
}
