document.addEventListener("DOMContentLoaded", () => {
  const today = new Date();
  let shown = new Date(today.getFullYear(), today.getMonth(), 1);
  let events = [];
  let assignments = [];
  const dayKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  async function render(loadData = true) {
    if (loadData) {
      [events, assignments] = await Promise.all([api("/events"), api("/assignments")]);
    }
    document.getElementById("calendarMonth").textContent = shown.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const first = new Date(shown.getFullYear(), shown.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const gridStart = new Date(first);
    gridStart.setDate(first.getDate() - offset);
    const grid = document.getElementById("calendarGrid");
    const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    grid.innerHTML = weekdays.map(day => `<span class="calendar-weekday">${day}</span>`).join("");
    for (let day = 0; day < 42; day += 1) {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + day);
      const key = dayKey(date);
      const dayEvents = [
        ...assignments.filter(item => String(item.due_at).slice(0, 10) === key).map(item => ({ title: item.title, type: "Due" })),
        ...events.filter(item => String(item.starts_at).slice(0, 10) === key).map(item => ({ title: item.title, type: "Event" })),
      ];
      const dateLabel = date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
      const eventLabel = dayEvents.length ? `, ${dayEvents.length} calendar item${dayEvents.length === 1 ? "" : "s"}` : "";
      const dayClasses = [
        "calendar-day",
        date.getMonth() !== shown.getMonth() ? "muted-day" : "",
        key === dayKey(today) ? "today-day" : "",
      ].filter(Boolean).join(" ");
      const visibleEvents = dayEvents.slice(0, 2).map(item => {
        const eventClass = item.type === "Due" ? "calendar-event-due" : "calendar-event-item";
        return `<span class="calendar-event ${eventClass}" title="${escapeHtml(item.type)}: ${escapeHtml(item.title)}">${escapeHtml(item.title)}</span>`;
      }).join("");
      const moreEvents = dayEvents.length > 2 ? `<span class="calendar-more">+${dayEvents.length - 2} more</span>` : "";
      grid.insertAdjacentHTML("beforeend", `<article class="${dayClasses}" aria-label="${dateLabel}${eventLabel}"><time class="calendar-day-number" datetime="${key}">${date.getDate()}</time>${visibleEvents}${moreEvents}</article>`);
    }
    document.getElementById("eventList").innerHTML = events.length ? events.map(event => `<div class="class-row calendar-event-row"><span class="row-main"><strong>${escapeHtml(event.title)}</strong><small>${new Date(event.starts_at).toLocaleString()}</small>${event.description ? `<span class="calendar-event-description">${escapeHtml(event.description)}</span>` : ""}${event.document_id ? `<a class="text-link calendar-document-link" href="docs.html?doc=${Number(event.document_id)}">Open document</a>` : ""}</span><button class="button button-quiet calendar-delete" data-delete-event="${event.id}" type="button" aria-label="Delete ${escapeHtml(event.title)}">Delete</button></div>`).join("") : `<div class="empty-state"><span aria-hidden="true">◷</span><strong>No calendar events yet</strong><p>Add a test, meeting, or reminder to get started.</p></div>`;
  }
  function changeMonth(amount) {
    shown.setMonth(shown.getMonth() + amount);
    render(false).catch(error => { document.getElementById("calendarMessage").textContent = error.message; });
  }
  document.getElementById("previousMonth").addEventListener("click", () => changeMonth(-1));
  document.getElementById("nextMonth").addEventListener("click", () => changeMonth(1));
  document.getElementById("eventForm").addEventListener("submit", async event => {
    event.preventDefault();
    const start = document.getElementById("eventStart").value;
    const end = document.getElementById("eventEnd").value;
    try {
      await api("/events", { method: "POST", body: JSON.stringify({
        title: document.getElementById("eventTitle").value.trim(),
        description: document.getElementById("eventDescription").value.trim() || null,
        starts_at: `${start.replace("T", " ")}:00`,
        ends_at: end ? `${end.replace("T", " ")}:00` : null,
      }) });
      event.target.reset();
      document.getElementById("calendarMessage").textContent = "Event added.";
      await render();
    } catch (error) { document.getElementById("calendarMessage").textContent = error.message; }
  });
  document.getElementById("eventList").addEventListener("click", async event => {
    const button = event.target.closest("[data-delete-event]");
    if (!button) return;
    try {
      button.disabled = true;
      await api(`/events/${button.dataset.deleteEvent}`, { method: "DELETE" });
      document.getElementById("calendarMessage").textContent = "Event deleted.";
      await render();
    }
    catch (error) {
      button.disabled = false;
      document.getElementById("calendarMessage").textContent = error.message;
    }
  });
  render().catch(error => { document.getElementById("calendarMessage").textContent = error.message; });
});
