const workerExamples = [
  { id: 1, name: "Carlos", surnameInitial: "M.", trade: "Plomero", rate: 14500, rating: 4.9, reviews: 84, location: "Posadas, Misiones", specialty: "Pérdidas y cañerías", initials: "CP", avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=160&h=160&fit=crop&crop=faces", verified: true, available: true, visitPolicy: "Visita diagnóstica sin cargo si realizás el trabajo. Materiales presupuestados aparte.", skills: ["Pérdidas y filtraciones", "Cambio de griferías", "Termotanques"], portfolio: [{ title: "Cambio de grifería", image: "https://images.unsplash.com/photo-1620626011761-996317b8d101?w=500&h=350&fit=crop" }, { title: "Reparación de cañería", image: "https://images.unsplash.com/photo-1607472586893-edb57bdc0e39?w=500&h=350&fit=crop" }, { title: "Instalación de termotanque", image: "https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=500&h=350&fit=crop" }], testimonials: [{ author: "Lucía R.", date: "Hace 2 semanas", text: "Llegó a horario y encontró enseguida de dónde venía la pérdida. Dejó todo prolijo." }, { author: "Martín G.", date: "Hace un mes", text: "Cambió la grifería y explicó todo antes de empezar. Muy recomendable." }, { author: "Ana P.", date: "Hace 2 meses", text: "Cumplió con el presupuesto y terminó el trabajo en el día." }] },
  { id: 2, name: "María", surnameInitial: "G.", trade: "Pintora", rate: 18000, rating: 5.0, reviews: 62, location: "Posadas, Misiones", specialty: "Interior y exterior", initials: "MG", avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=160&h=160&fit=crop&crop=faces", verified: true, available: true, visitPolicy: "Presupuesto sin cargo con visita coordinada. Pintura y materiales se cotizan por separado.", skills: ["Interiores y exteriores", "Enduido y grietas", "Cielorrasos"], portfolio: [{ title: "Living renovado", image: "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=500&h=350&fit=crop" }, { title: "Paredes y terminaciones", image: "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=500&h=350&fit=crop" }, { title: "Frente exterior", image: "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=500&h=350&fit=crop" }], testimonials: [{ author: "Sofía B.", date: "Hace 3 semanas", text: "Súper prolija con los detalles y muy cumplidora con los tiempos." }, { author: "Diego C.", date: "Hace un mes", text: "Dejó las paredes impecables. Trabajó con mucho cuidado en casa." }, { author: "Marta L.", date: "Hace 2 meses", text: "Muy amable, puntual y clara con el presupuesto." }] },
  { id: 3, name: "Juan", surnameInitial: "M.", trade: "Electricista", rate: 16500, rating: 4.8, reviews: 47, location: "Garupá, Misiones", specialty: "Instalaciones y tableros", initials: "JM", avatar: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=160&h=160&fit=crop&crop=faces", verified: true, available: true, visitPolicy: "Diagnóstico con costo bonificado al realizar la reparación. Materiales cotizados aparte.", skills: ["Instalaciones domiciliarias", "Tableros eléctricos", "Iluminación"], portfolio: [{ title: "Tablero renovado", image: "https://images.unsplash.com/photo-1621905251918-48416bd8575a?w=500&h=350&fit=crop" }, { title: "Iluminación de cocina", image: "https://images.unsplash.com/photo-1556912172-45b7abe8b7e1?w=500&h=350&fit=crop" }, { title: "Instalación segura", image: "https://images.unsplash.com/photo-1621905252507-b35492cc74b4?w=500&h=350&fit=crop" }], testimonials: [{ author: "Paula D.", date: "Hace 10 días", text: "Revisó toda la instalación y explicó cada arreglo con paciencia." }, { author: "Ezequiel F.", date: "Hace 5 semanas", text: "Puntual y responsable. Dejó el tablero ordenado y seguro." }, { author: "Carla M.", date: "Hace 2 meses", text: "Resolvió el problema de iluminación en una sola visita." }] },
  { id: 4, name: "Sofía", surnameInitial: "R.", trade: "Carpintera", rate: 22000, rating: 5.0, reviews: 38, location: "Posadas, Misiones", specialty: "Muebles a medida", initials: "SR", avatar: "https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=160&h=160&fit=crop&crop=faces", verified: true, available: false, visitPolicy: "Visita y medición sin cargo para proyectos confirmados. Insumos incluidos en el presupuesto.", skills: ["Muebles a medida", "Puertas y marcos", "Reparación de muebles"], portfolio: [{ title: "Estantes a medida", image: "https://images.unsplash.com/photo-1594620302200-9a762244a156?w=500&h=350&fit=crop" }, { title: "Mueble de guardado", image: "https://images.unsplash.com/photo-1595428774223-ef52624120d2?w=500&h=350&fit=crop" }, { title: "Mesa restaurada", image: "https://images.unsplash.com/photo-1533090481720-856c6e3c1fdc?w=500&h=350&fit=crop" }], testimonials: [{ author: "Florencia A.", date: "Hace 2 semanas", text: "El mueble quedó hermoso y aprovechó perfecto el espacio." }, { author: "Ramiro T.", date: "Hace un mes", text: "Muy detallista y respetó los plazos acordados." }, { author: "Nora S.", date: "Hace 3 meses", text: "Restauró una mesa familiar con muchísimo cuidado." }] },
  { id: 5, name: "Diego", surnameInitial: "L.", trade: "Carpintero", rate: 19000, rating: 4.8, reviews: 53, location: "Posadas, Misiones", specialty: "Puertas y arreglos", initials: "DL", avatar: "https://images.unsplash.com/photo-1504257432389-52343af06ae3?w=160&h=160&fit=crop&crop=faces", verified: true, available: true, visitPolicy: "Presupuesto sin cargo para trabajos acordados. Herrajes y materiales se presupuestan aparte.", skills: ["Puertas y marcos", "Reparación de muebles", "Colocación de estantes"], portfolio: [{ title: "Puerta restaurada", image: "https://images.unsplash.com/photo-1503602642458-232111445657?w=500&h=350&fit=crop" }, { title: "Estantes flotantes", image: "https://images.unsplash.com/photo-1594620302200-9a762244a156?w=500&h=350&fit=crop" }, { title: "Mueble reparado", image: "https://images.unsplash.com/photo-1595428774223-ef52624120d2?w=500&h=350&fit=crop" }], testimonials: [{ author: "Mariano V.", date: "Hace 2 semanas", text: "Ajustó varias puertas de casa, todo rápido y sin vueltas." }, { author: "Elisa F.", date: "Hace 6 semanas", text: "Buen trabajo y comunicación clara desde el primer día." }, { author: "Pablo N.", date: "Hace 2 meses", text: "Reparó el bajo mesada y quedó como nuevo." }] },
  { id: 6, name: "Elena", surnameInitial: "F.", trade: "Pintora", rate: 17500, rating: 4.9, reviews: 71, location: "Candelaria, Misiones", specialty: "Terminaciones prolijas", initials: "EF", avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=160&h=160&fit=crop&crop=faces", verified: true, available: true, visitPolicy: "Visita de evaluación sin costo. Materiales incluidos según el tipo de terminación elegida.", skills: ["Interiores y exteriores", "Enduido y grietas", "Látex y esmaltes"], portfolio: [{ title: "Dormitorio renovado", image: "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=500&h=350&fit=crop" }, { title: "Pared con terminación", image: "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=500&h=350&fit=crop" }, { title: "Ambiente luminoso", image: "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=500&h=350&fit=crop" }], testimonials: [{ author: "Cecilia M.", date: "Hace 3 semanas", text: "Muy cuidadosa con los muebles y cumplió exactamente lo pactado." }, { author: "Iván R.", date: "Hace 2 meses", text: "Terminaciones impecables y dejó todo limpio al terminar." }, { author: "Laura G.", date: "Hace 3 meses", text: "Nos asesoró con los colores y el resultado quedó buenísimo." }] },
  { id: 7, name: "Miguel", surnameInitial: "A.", trade: "Pintor", rate: 16000, rating: 4.7, reviews: 29, location: "Posadas, Misiones", specialty: "Preparación de paredes", initials: "MA", avatar: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=160&h=160&fit=crop&crop=faces", verified: true, available: true, visitPolicy: "Cotización clara luego de revisar las superficies. Materiales detallados por separado.", skills: ["Preparación de paredes", "Enduido y grietas", "Pintura interior"], portfolio: [{ title: "Paredes listas para pintar", image: "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=500&h=350&fit=crop" }, { title: "Reparación de grietas", image: "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=500&h=350&fit=crop" }, { title: "Pintura interior", image: "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=500&h=350&fit=crop" }], testimonials: [{ author: "Verónica P.", date: "Hace 3 semanas", text: "Preparó las paredes con mucha paciencia. Quedaron perfectas." }, { author: "Hernán D.", date: "Hace 2 meses", text: "Respetó horarios y mantuvo todo ordenado." }, { author: "Noelia S.", date: "Hace 3 meses", text: "Buen asesoramiento y precio razonable." }] },
  { id: 8, name: "Laura", surnameInitial: "P.", trade: "Plomera", rate: 15500, rating: 5.0, reviews: 44, location: "Posadas, Misiones", specialty: "Baños y griferías", initials: "LP", avatar: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=160&h=160&fit=crop&crop=faces", verified: true, available: true, visitPolicy: "Diagnóstico sin cargo si se concreta el arreglo. Repuestos y materiales a cargo del cliente.", skills: ["Baños y griferías", "Pérdidas y filtraciones", "Instalación de sanitarios"], portfolio: [{ title: "Baño renovado", image: "https://images.unsplash.com/photo-1620626011761-996317b8d101?w=500&h=350&fit=crop" }, { title: "Grifería instalada", image: "https://images.unsplash.com/photo-1607472586893-edb57bdc0e39?w=500&h=350&fit=crop" }, { title: "Sanitarios nuevos", image: "https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=500&h=350&fit=crop" }], testimonials: [{ author: "Micaela A.", date: "Hace 2 semanas", text: "Fue muy amable y resolvió una pérdida que venía hace días." }, { author: "Gabriel L.", date: "Hace un mes", text: "Trabajo prolijo, llegó puntual y cobró lo presupuestado." }, { author: "Rocío F.", date: "Hace 2 meses", text: "Cambió sanitarios y griferías, quedó todo impecable." }] },
  { id: 9, name: "Nicolás", surnameInitial: "B.", trade: "Electricista", rate: 20000, rating: 4.9, reviews: 35, location: "Posadas, Misiones", specialty: "Urgencias y mantenimiento", initials: "NB", avatar: "https://images.unsplash.com/photo-1531384441138-2736e62e0919?w=160&h=160&fit=crop&crop=faces", verified: true, available: false, visitPolicy: "Visita diagnóstica bonificada al realizar el trabajo. Materiales detallados en el presupuesto.", skills: ["Urgencias eléctricas", "Mantenimiento", "Llaves térmicas y disyuntores"], portfolio: [{ title: "Tablero actualizado", image: "https://images.unsplash.com/photo-1621905251918-48416bd8575a?w=500&h=350&fit=crop" }, { title: "Luminarias nuevas", image: "https://images.unsplash.com/photo-1556912172-45b7abe8b7e1?w=500&h=350&fit=crop" }, { title: "Revisión de instalación", image: "https://images.unsplash.com/photo-1621905252507-b35492cc74b4?w=500&h=350&fit=crop" }], testimonials: [{ author: "Federico M.", date: "Hace un mes", text: "Revisó la instalación completa y nos explicó qué necesitaba cambiarse." }, { author: "Mariela C.", date: "Hace 2 meses", text: "Muy profesional, dejó el trabajo seguro y ordenado." }, { author: "Tomás G.", date: "Hace 3 meses", text: "Resolvió un corte intermitente que nadie encontraba." }] },
];

const additionalDemoTestimonials = {
  4: [
    { author: "Julia M.", date: "Hace 4 meses", text: "Me ayudó a definir las medidas y el resultado quedó muy bien." },
    { author: "Andrés P.", date: "Hace 5 meses", text: "Respetó lo acordado y cuidó cada terminación." },
    { author: "Mónica S.", date: "Hace 6 meses", text: "El trabajo quedó prolijo y aprovechó bien el espacio." },
  ],
};

export const workers = workerExamples.map((worker) => {
  const verification = { identityConfirmed: false, tradeEvidence: false };
  const rehireRate = [94, 97, 91, 98, 93, 96, 89, 98, 92][worker.id - 1];

  return {
    ...worker,
    serviceCategory: worker.serviceCategory || "trade",
    verification,
    verified: verification.identityConfirmed && verification.tradeEvidence,
    profileStatus: "published",
    metricsSource: worker.metricsSource || "demo",
    portfolioSource: worker.portfolioSource || (worker.portfolio && worker.portfolio.length ? "demo" : "none"),
    portfolio: (worker.portfolio || []).map((project) => ({
      ...project,
      format: project.format || "result-only",
    })),
    rehireRate,
    rehireVotes: { positive: rehireRate, total: 100 },
    subscription: { id: `demo-subscription-${worker.id}`, status: "active", paymentMethodAuthorized: false, provider: "demo", currentPeriodEnd: null },
    testimonials: [
      ...worker.testimonials,
      ...(additionalDemoTestimonials[worker.id] || []),
    ].map((review, index) => ({
      ...review,
      id: `demo-review-${worker.id}-${index + 1}`,
      rating: Math.max(3, Math.min(5, worker.rating + [0, 0.1, -0.2][index % 3])),
      highlight: ["Puntualidad", "Prolijidad", "Presupuesto"][index % 3],
      workerResponse: index === 0 ? "¡Gracias por la confianza! Me alegra que haya salido todo bien." : null,
    })),
  };
});

export function withLocalReviews(worker, localReviews = []) {
  const reviews = localReviews.filter((review) => review.workerId === worker.id);
  if (!reviews.length) return worker;

  const base = worker.localMetricsBase || worker;
  const reviewCount = Number(base.reviews) || 0;
  const totalReviews = reviewCount + reviews.length;
  const totalRating = (Number(base.rating) || 0) * reviewCount
    + reviews.reduce((total, review) => total + review.rating, 0);
  const rehireVotes = base.rehireVotes || {
    positive: Math.round(((Number(base.rehireRate) || 0) / 100) * reviewCount),
    total: reviewCount,
  };
  const localRehireCount = reviews.filter((review) => review.wouldRehire).length;
  const totalRehireVotes = rehireVotes.total + reviews.length;
  const totalPositiveRehireVotes = rehireVotes.positive + localRehireCount;
  const testimonials = reviews.map((review) => ({
    id: review.id,
    author: review.author,
    date: new Date(review.createdAt).toLocaleDateString("es-AR"),
    text: review.text,
    rating: review.rating,
    highlight: review.highlight,
    workerResponse: review.workerResponse,
    wouldRehire: review.wouldRehire,
  }));

  return {
    ...worker,
    rating: totalRating / totalReviews,
    reviews: totalReviews,
    rehireRate: totalRehireVotes
      ? Math.round((totalPositiveRehireVotes / totalRehireVotes) * 100)
      : 0,
    rehireVotes: { positive: totalPositiveRehireVotes, total: totalRehireVotes },
    testimonials: [...(worker.testimonials || []), ...testimonials],
    localMetricsBase: {
      rating: base.rating,
      reviews: base.reviews,
      rehireRate: base.rehireRate,
      rehireVotes,
    },
  };
}

export function formatRate(amount) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(amount);
}
