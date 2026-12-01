(() => {
  const root = document.getElementById("event-page");
  const slug = root?.dataset.eventSlug;
  const allowedSlugs = new Set(["hackathon", "bit-quiz", "esports", "reel-making", "workshops"]);
  const toast = document.getElementById("event-toast");
  const modal = document.getElementById("event-registration-modal");
  const lightbox = document.getElementById("event-lightbox");
  let eventRow = null;
  let currentUser = null;
  let registered = false;

  function node(tag, className, value) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined && value !== null) element.textContent = String(value);
    return element;
  }

  function showToast(message, isError = false) {
    toast.textContent = message;
    toast.classList.toggle("text-red-300", isError);
    toast.classList.remove("hidden");
    window.setTimeout(() => toast.classList.add("hidden"), 4500);
  }

  function cleanImageUrl(value) {
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) ? url.href : null;
    } catch {
      return null;
    }
  }

  function youtubeVideoId(value) {
    const raw = value.trim();
    if (/^[\w-]{11}$/.test(raw)) return raw;
    try {
      const url = new URL(raw);
      if (url.hostname === "youtu.be" || url.hostname === "www.youtu.be") {
        return url.pathname.split("/").filter(Boolean)[0] || null;
      }
      if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
        return url.searchParams.get("v") || url.pathname.match(/\/(?:live|embed|shorts)\/([\w-]{11})/)?.[1] || null;
      }
    } catch {
      return null;
    }
    return null;
  }

  function createStreamEmbed(value) {
    const raw = value.trim();
    const videoId = youtubeVideoId(raw);
    if (videoId && /^[\w-]{11}$/.test(videoId)) {
      return {
        type: "youtube",
        src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=0&rel=0`,
        id: videoId
      };
    }

    try {
      const url = new URL(raw);
      const parent = encodeURIComponent(window.location.hostname);
      if (["twitch.tv", "www.twitch.tv"].includes(url.hostname)) {
        const segments = url.pathname.split("/").filter(Boolean);
        if (segments.length === 1 && /^[a-zA-Z0-9_]{3,25}$/.test(segments[0])) {
          return {
            type: "twitch",
            src: `https://player.twitch.tv/?channel=${encodeURIComponent(segments[0])}&parent=${parent}`
          };
        }
        if (segments.length === 2 && segments[0] === "videos" && /^\d+$/.test(segments[1])) {
          return {
            type: "twitch",
            src: `https://player.twitch.tv/?video=${encodeURIComponent(segments[1])}&parent=${parent}`
          };
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  function renderStage() {
    if (slug !== "esports" && !eventRow.stream_url) return null;
    const section = node("section", "event-panel rounded-3xl p-5 sm:p-7");
    const header = node("div", "mb-5 flex flex-wrap items-center justify-between gap-3");
    const heading = node("div");
    heading.append(
      node("p", "text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500", "The arena"),
      node("h2", "mt-1 text-xl font-semibold text-white", "Live Broadcast Stage")
    );
    const badge = node("span", "event-live-badge inline-flex items-center gap-2 rounded-full border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-[10px] font-bold tracking-[0.14em] text-red-300");
    badge.append(node("span", "event-live-dot h-2 w-2 rounded-full bg-red-500"), document.createTextNode("LIVE BROADCAST"));
    header.append(heading, badge);
    section.appendChild(header);

    const embed = eventRow.stream_url ? createStreamEmbed(eventRow.stream_url) : null;
    if (!embed) {
      section.appendChild(node("p", "rounded-2xl border border-white/10 bg-black/20 p-5 text-sm leading-relaxed text-zinc-400",
        eventRow.stream_url ? "The broadcast link is not a supported YouTube Live or Twitch URL." : "The broadcast link will appear here when the organizers go live."));
      return section;
    }

    const layout = node("div", embed.type === "youtube" ? "grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]" : "grid gap-4");
    const frame = node("div", "event-stage-frame overflow-hidden rounded-2xl border border-white/10");
    const iframe = document.createElement("iframe");
    iframe.src = embed.src;
    iframe.title = `${eventRow.title} live broadcast`;
    iframe.loading = "lazy";
    iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    iframe.allowFullscreen = true;
    frame.appendChild(iframe);
    layout.appendChild(frame);

    if (embed.type === "youtube") {
      const chat = node("div", "hidden min-h-[300px] overflow-hidden rounded-2xl border border-white/10 bg-black/20");
      chat.classList.add("event-chat-panel");
      const chatFrame = document.createElement("iframe");
      chatFrame.src = `https://www.youtube.com/live_chat?v=${encodeURIComponent(embed.id)}&embed_domain=${encodeURIComponent(window.location.hostname)}`;
      chatFrame.title = `${eventRow.title} live chat`;
      chatFrame.loading = "lazy";
      chatFrame.setAttribute("allow", "autoplay");
      chatFrame.className = "h-[400px] w-full border-0";
      chat.appendChild(chatFrame);
      layout.appendChild(chat);

      const chatToggle = node("button", "mt-3 rounded-full border border-white/10 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:border-white/25 hover:text-white", "Show live chat");
      chatToggle.type = "button";
      chatToggle.addEventListener("click", () => {
        const isHidden = chat.classList.toggle("hidden");
        chatToggle.textContent = isHidden ? "Show live chat" : "Hide live chat";
      });
      section.append(layout, chatToggle);
    } else {
      section.appendChild(layout);
    }
    return section;
  }

  function renderWinners() {
    const section = node("section", "mt-14");
    section.append(node("p", "text-[10px] font-semibold uppercase tracking-[0.18em] text-[#a6e34a]", "The hall of fame"));
    section.append(node("h2", "mt-2 text-2xl font-semibold tracking-tight text-white", "Previous Winners"));
    const winners = Array.isArray(eventRow.previous_winners) ? eventRow.previous_winners : [];
    if (!winners.length) {
      section.appendChild(node("p", "event-panel mt-5 rounded-2xl p-6 text-sm text-zinc-400", "Our past champions will be celebrated here."));
      return section;
    }
    const grid = node("div", "mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3");
    winners.forEach((winner) => {
      const card = node("article", "event-panel rounded-2xl border-[#a6e34a]/20 p-5");
      const top = node("div", "flex items-center justify-between gap-3");
      top.append(node("span", "text-xs font-bold uppercase tracking-[0.12em] text-[#a6e34a]", String(winner.year ?? "Winner")));
      top.append(node("span", "text-xl text-[#d4af37]", "🏆"));
      card.append(top, node("h3", "mt-4 text-base font-semibold text-white", winner.team || "Champion team"));
      card.appendChild(node("p", "mt-2 text-sm leading-relaxed text-zinc-400", winner.project || "Project details coming soon."));
      grid.appendChild(card);
    });
    section.appendChild(grid);
    return section;
  }

  function renderGallery() {
    const section = node("section", "mt-14");
    section.append(node("p", "text-[10px] font-semibold uppercase tracking-[0.18em] text-[#a6e34a]", "Moments & memories"));
    section.append(node("h2", "mt-2 text-2xl font-semibold tracking-tight text-white", "Event Photo Dump"));
    const photos = (Array.isArray(eventRow.photo_dump) ? eventRow.photo_dump : [])
      .map(cleanImageUrl)
      .filter(Boolean);
    if (!photos.length) {
      section.appendChild(node("div", "event-panel mt-5 rounded-2xl border-dashed p-8 text-center text-sm text-zinc-400",
        "Photos from this event will be added here."));
      return section;
    }
    const grid = node("div", "mt-5 columns-1 gap-4 sm:columns-2 lg:columns-3");
    photos.forEach((url, index) => {
      const button = node("button", "event-photo mb-4 block w-full overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] text-left");
      button.type = "button";
      button.setAttribute("aria-label", `View event photo ${index + 1} full screen`);
      const image = document.createElement("img");
      image.src = url;
      image.alt = `${eventRow.title} event photo ${index + 1}`;
      image.loading = "lazy";
      image.className = "h-auto max-h-[34rem] w-full object-cover transition duration-500 hover:scale-[1.025]";
      button.appendChild(image);
      button.addEventListener("click", () => {
        const lightboxImage = document.getElementById("event-lightbox-image");
        lightboxImage.src = url;
        lightboxImage.alt = image.alt;
        lightbox.showModal();
      });
      grid.appendChild(button);
    });
    section.appendChild(grid);
    return section;
  }

  function renderPage(count) {
    root.replaceChildren();
    const remaining = eventRow.max_seats == null ? null : Math.max(0, Number(eventRow.max_seats) - count);
    const hero = node("section", "event-panel relative overflow-hidden rounded-[2rem] p-7 sm:p-10 lg:p-14");
    const glow = node("div", "pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-[#76b900]/10 blur-3xl");
    const heroContent = node("div", "relative max-w-4xl");
    const eyebrow = node("div", "flex flex-wrap items-center gap-2");
    eyebrow.append(node("span", "rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-300", eventRow.category));
    if (eventRow.is_open) {
      eyebrow.append(node("span", "rounded-full border border-[#76b900]/40 bg-[#76b900]/10 px-3 py-1 text-[10px] font-bold tracking-[0.12em] text-[#a6e34a]", "LIVE NOW"));
    } else {
      eyebrow.append(node("span", "rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] font-semibold tracking-[0.12em] text-zinc-400", "COMING SOON"));
    }
    heroContent.append(eyebrow);
    heroContent.append(node("h1", "mt-6 text-4xl font-semibold tracking-tight text-white sm:text-6xl", eventRow.title));
    heroContent.append(node("p", "mt-5 max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base",
      eventRow.objective || "Event details will be announced soon."));

    const info = node("div", "mt-8 grid gap-3 sm:grid-cols-3");
    [
      ["DATE", eventRow.event_date],
      ["VENUE", eventRow.venue],
      ["SEATS", remaining == null ? `${count} registered · Unlimited` : `${count} registered · ${remaining} left`]
    ].forEach(([label, value]) => {
      const item = node("div", "rounded-2xl border border-white/[0.08] bg-black/20 px-4 py-3");
      item.append(node("p", "text-[9px] font-semibold tracking-[0.15em] text-zinc-500", label));
      item.append(node("p", "mt-1 text-sm font-medium text-zinc-100", value));
      info.appendChild(item);
    });
    heroContent.appendChild(info);

    const actions = node("div", "mt-8 flex flex-wrap items-center gap-3");
    if (eventRow.is_open) {
      const register = node("button", "rounded-full bg-[#76b900] px-6 py-3 text-xs font-semibold text-black shadow-[0_0_26px_rgba(118,185,0,0.2)] transition hover:bg-[#8ad000]", registered ? "✓ Registered" : "Register Now");
      register.type = "button";
      register.disabled = registered || remaining === 0;
      if (registered || remaining === 0) register.className += " cursor-not-allowed opacity-60";
      if (!registered && remaining !== 0) register.addEventListener("click", openRegistration);
      if (remaining === 0) register.textContent = "Event Full";
      actions.appendChild(register);
    } else {
      actions.appendChild(node("span", "rounded-full border border-white/10 bg-white/[0.04] px-5 py-3 text-xs font-semibold tracking-wide text-zinc-400", "COMING SOON"));
    }
    actions.appendChild(node("span", "text-xs text-zinc-500", eventRow.is_team_event ? "Team event" : "Individual registration"));
    heroContent.appendChild(actions);
    hero.append(glow, heroContent);
    root.appendChild(hero);

    const stage = renderStage();
    if (stage) {
      const stageWrap = node("div", "mt-10");
      stageWrap.appendChild(stage);
      root.appendChild(stageWrap);
    }

    const details = node("section", "mt-14 grid gap-5 lg:grid-cols-[0.9fr_1.1fr]");
    const objective = node("article", "event-panel rounded-3xl p-6 sm:p-8");
    objective.append(node("p", "text-[10px] font-semibold uppercase tracking-[0.18em] text-[#a6e34a]", "Why we gather"));
    objective.append(node("h2", "mt-2 text-2xl font-semibold tracking-tight text-white", "Event Objective"));
    objective.append(node("p", "mt-4 text-sm leading-7 text-zinc-300", eventRow.objective || "Details will be announced soon."));
    if (slug === "workshops" && Array.isArray(eventRow.workshop_topics) && eventRow.workshop_topics.length) {
      objective.append(node("h3", "mt-7 text-[10px] font-semibold uppercase tracking-[0.15em] text-zinc-500", "Workshop Topics"));
      const topics = node("div", "mt-3 flex flex-wrap gap-2");
      eventRow.workshop_topics.forEach((topic) => topics.appendChild(node("span", "rounded-full border border-[#76b900]/25 bg-[#76b900]/[0.08] px-3 py-1.5 text-xs text-zinc-200", topic)));
      objective.appendChild(topics);
    }

    const rules = node("article", "event-panel rounded-3xl p-6 sm:p-8");
    rules.append(node("p", "text-[10px] font-semibold uppercase tracking-[0.18em] text-[#a6e34a]", "Play fair. Build boldly."));
    rules.append(node("h2", "mt-2 text-2xl font-semibold tracking-tight text-white", "Rules & Regulations"));
    const list = node("ol", "event-rule-list mt-5 space-y-4");
    const rulesList = Array.isArray(eventRow.rules) ? eventRow.rules : [];
    if (rulesList.length) {
      rulesList.forEach((rule) => {
        const item = node("li", "flex gap-3 text-sm leading-relaxed text-zinc-300");
        item.appendChild(node("span", "min-w-0", rule));
        list.appendChild(item);
      });
    } else {
      list.appendChild(node("li", "text-sm text-zinc-400", "Rules will be published soon."));
    }
    rules.appendChild(list);
    details.append(objective, rules);
    root.appendChild(details);
    root.append(renderWinners(), renderGallery());
  }

  function openRegistration() {
    if (!eventRow?.is_open) return;
    if (!currentUser) {
      const next = `/${slug}/`;
      window.location.href = `/login.html?next=${encodeURIComponent(next)}`;
      return;
    }
    document.getElementById("registration-event-id").value = eventRow.id;
    document.getElementById("registration-title").textContent = eventRow.title;
    document.getElementById("registration-name").value = currentUser.profile?.full_name || currentUser.user.email.split("@")[0];
    document.getElementById("registration-email").value = currentUser.user.email;
    document.getElementById("registration-grade").value = ["Grade 11", "Grade 12"].includes(currentUser.profile?.department) ? currentUser.profile.department : "";
    document.getElementById("registration-team-wrap").classList.toggle("hidden", !eventRow.is_team_event);
    document.getElementById("registration-team").required = Boolean(eventRow.is_team_event);
    modal.classList.remove("hidden");
    document.getElementById("registration-name").focus();
  }

  function closeRegistration() {
    modal.classList.add("hidden");
  }

  async function submitRegistration(formEvent) {
    formEvent.preventDefault();
    const button = document.getElementById("submit-registration");
    button.disabled = true;
    button.textContent = "Submitting...";
    const { error } = await sb.rpc("register_for_club_event", {
      p_event_id: document.getElementById("registration-event-id").value,
      p_full_name: document.getElementById("registration-name").value.trim(),
      p_phone: document.getElementById("registration-phone").value.trim(),
      p_grade: document.getElementById("registration-grade").value,
      p_stream: document.getElementById("registration-stream").value.trim(),
      p_class_timing: document.getElementById("registration-class-timing").value.trim(),
      p_section: document.getElementById("registration-section").value.trim(),
      p_team_name: document.getElementById("registration-team").value.trim(),
      p_extra_notes: document.getElementById("registration-notes").value.trim()
    });
    button.disabled = false;
    button.textContent = "Confirm Registration";
    if (error) {
      showToast(`Registration failed: ${error.message}`, true);
      return;
    }
    registered = true;
    closeRegistration();
    showToast("Registration confirmed.");
    await loadEvent();
  }

  async function loadEvent() {
    if (!slug || !allowedSlugs.has(slug)) {
      root.textContent = "This event page is not available.";
      return;
    }
    const [{ data: event, error: eventError }, { data: counts, error: countsError }, { data: { session }, error: sessionError }] = await Promise.all([
      sb.from("club_events").select("*").eq("slug", slug).maybeSingle(),
      sb.rpc("get_event_registration_counts"),
      sb.auth.getSession()
    ]);
    if (eventError || countsError || sessionError) {
      root.textContent = `Unable to load this event: ${(eventError || countsError || sessionError).message}`;
      root.classList.add("text-red-300");
      return;
    }
    if (!event) {
      root.textContent = "This event is not available yet.";
      return;
    }
    eventRow = event;
    if (session?.user) {
      const { data: profile, error: profileError } = await sb.from("profiles").select("full_name,department").eq("id", session.user.id).maybeSingle();
      if (profileError) {
        root.textContent = `Unable to load your profile: ${profileError.message}`;
        root.classList.add("text-red-300");
        return;
      }
      currentUser = { user: session.user, profile };
      const { data: registrations, error: registrationError } = await sb.from("event_registrations").select("event_id").eq("event_id", event.id);
      if (registrationError) {
        root.textContent = `Unable to check your registration: ${registrationError.message}`;
        root.classList.add("text-red-300");
        return;
      }
      registered = Boolean(registrations?.length);
    }
    const count = Number((counts || []).find((row) => row.event_id === event.id)?.registered_count || 0);
    renderPage(count);
  }

  document.getElementById("close-registration").addEventListener("click", closeRegistration);
  document.getElementById("cancel-registration").addEventListener("click", closeRegistration);
  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeRegistration();
  });
  document.getElementById("registration-form").addEventListener("submit", submitRegistration);
  document.getElementById("event-lightbox-close").addEventListener("click", () => lightbox.close());
  lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) lightbox.close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.classList.contains("hidden")) closeRegistration();
  });

  loadEvent();
})();
