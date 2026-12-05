(function () {
    "use strict";

    const model = window.aviorModel;
    const collections = window.aviorCollections;
    if (!model || !collections) {
        console.error("AVIOR: модель не инициализирована");
        return;
    }

    const KEYS = { users: "aviorUsers", session: "aviorCurrentUser", cart: "aviorCartByClient" };
    const demoUsers = [
        { name: "Клиент AVIOR", email: "client@avior.by", password: "Client123", role: "client", phone: "+375291234567", clientId: "CL-001" },
        { name: "Администратор AVIOR", email: "admin@avior.by", password: "Admin123", role: "admin", phone: "+375292222222" },
        { name: "Руководитель AVIOR", email: "director@avior.by", password: "Director123", role: "director", phone: "+375293333333" }
    ];
    const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); } catch (_) { return fallback; } };
    let users = read(KEYS.users, []);
    let currentUser = read(KEYS.session, null);
    let selectedBookingId = null;
    let bookingPage = 0;
    let bookingQuery = "";
    let bookingStatus = "all";
    const storedCarts = read(KEYS.cart, {});
    const savedCarts = Array.isArray(storedCarts) ? {} : storedCarts;
    let cart = [];
    window.currentUser = currentUser;

    const $ = (selector, root = document) => root.querySelector(selector);
    const all = (selector, root = document) => [...root.querySelectorAll(selector)];
    const saveSession = () => currentUser ? localStorage.setItem(KEYS.session, JSON.stringify(currentUser)) : localStorage.removeItem(KEYS.session);
    const loadClientCart = () => { const id = clientId(); cart = id ? (savedCarts[id] || []) : []; };
    const saveCart = () => { const id = clientId(); if (id) { savedCarts[id] = cart; localStorage.setItem(KEYS.cart, JSON.stringify(savedCarts)); } };
    const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
    const fmtDate = value => new Date(value).toLocaleString("ru-RU", { dateStyle: "medium", timeStyle: "short" });
    const nextId = (prefix, collection) => {
        const numbers = collection._objs.map(item => Number(String(item.id).match(/(\d+)$/)?.[1] || 0));
        return `${prefix}-${String(Math.max(0, ...numbers) + 1).padStart(3, "0")}`;
    };
    const track = id => collections.tracks.getObj(id);
    const kart = id => collections.karts.getObj(id);
    const clientId = () => currentUser?.clientId || collections.clients.getObjs(0, collections.clients.getCount()).find(c => c.phone === currentUser?.phone)?.id;
    const notify = message => { const node = document.createElement("div"); node.className = "lab7-notice"; node.textContent = message; document.body.appendChild(node); setTimeout(() => node.remove(), 3500); };

    function repairBookingDate() {
        const booking = collections.bookings.getObj("AV-021");
        if (!booking) return;
        const date = new Date(booking.dateTime);
        // Repair only the corrupted date; preserve valid user changes and status.
        if (booking.dateTime == null || !Number.isFinite(date.getTime()) || date.getFullYear() === 1970) {
            model.edit("bookings", booking.id, { dateTime: new Date("2026-12-27T18:00:00+03:00") });
        }
    }

    function ensureDemoClientHistory() {
        const existing = collections.bookings.getObjs(0, collections.bookings.getCount()).filter(item => item.clientId === "CL-001" && item.status === "Завершено");
        for (let index = existing.length; index < 12; index++) {
            const trackId = ["TR-001", "TR-002", "TR-003"][index % 3];
            const kartId = trackId === "TR-001" ? "K-002" : trackId === "TR-002" ? "K-005" : "K-007";
            model.add("bookings", { id: nextId("AV", collections.bookings), createdAt: new Date("2026-09-01T10:00:00"), author: "admin", clientId: "CL-001", trackId, kartId, dateTime: new Date(2026, 8, index + 1, 12 + (index % 6), 0), ridesCount: 1, rideDuration: 10, participantsCount: 1, trainingType: index % 3 === 0 ? "Без обучения" : index % 3 === 1 ? "Групповое" : "Индивидуальное", status: "Завершено", price: 85 });
        }
        const demoBookings = collections.bookings.getObjs(0, collections.bookings.getCount()).filter(item => item.clientId === "CL-001" && item.status === "Завершено");
        collections.payments.getObjs(0, collections.payments.getCount()).forEach(item => {
            if (item.clientId) return;
            const booking = collections.bookings.getObj(item.targetId);
            const subscription = collections.subscriptions.getObj(item.targetId);
            if (booking?.clientId) model.edit("payments", item.id, { clientId: booking.clientId });
            else if (subscription?.clientId) model.edit("payments", item.id, { clientId: subscription.clientId });
            else if (item.targetType === "Equipment" && item.targetId === "EQ-001") model.edit("payments", item.id, { clientId: "CL-001" });
        });
        const paidTargets = new Set(collections.payments.getObjs(0, collections.payments.getCount()).map(item => item.targetId));
        demoBookings.forEach(item => {
            if (!paidTargets.has(item.id)) model.add("payments", { id: nextId("PAY", collections.payments), clientId: "CL-001", amount: item.price, paymentMethod: "Банковская карта", paymentDate: item.dateTime, paymentStatus: "Оплачено", targetType: "Booking", targetId: item.id });
        });
        const demoSubscription = collections.subscriptions.getObjs(0, collections.subscriptions.getCount()).find(item => item.clientId === "CL-001");
        if (demoSubscription && !paidTargets.has(demoSubscription.id)) model.add("payments", { id: nextId("PAY", collections.payments), clientId: "CL-001", amount: demoSubscription.price, paymentMethod: "Банковская карта", paymentDate: demoSubscription.createdAt, paymentStatus: "Оплачено", targetType: "Subscription", targetId: demoSubscription.id });
        if (!collections.payments.getObjs(0, collections.payments.getCount()).some(item => item.clientId === "CL-001" && item.targetType === "Equipment")) model.add("payments", { id: nextId("PAY", collections.payments), clientId: "CL-001", amount: 320, paymentMethod: "Банковская карта", paymentDate: new Date("2026-11-25T12:00:00"), paymentStatus: "Оплачено", targetType: "Equipment", targetId: "EQ-001" });
        model.save();
    }

    function ensureDemoReportData() {
        const demoDates = ["2026-11-20T12:00:00", "2026-11-21T13:00:00", "2026-11-22T14:00:00"];
        const tracks = ["TR-001", "TR-002", "TR-003"];
        demoDates.forEach((value, index) => {
            const exists = collections.bookings.getObjs(0, collections.bookings.getCount()).some(item => item.dateTime?.toISOString?.().startsWith(value));
            if (exists) return;
            model.add("bookings", { id: nextId("AV", collections.bookings), createdAt: new Date(value), author: "admin", clientId: `CL-00${index + 2}`, trackId: tracks[index], kartId: `K-00${index + 4}`, dateTime: new Date(value), ridesCount: 1, rideDuration: 15, participantsCount: index === 1 ? 3 : 1, trainingType: "Без обучения", status: STATUS.completed, price: 85 });
        });
    }

    function setupAuth() {
        const auth = $("#authScreen");
        const login = $("#loginForm");
        const register = $("#registerForm");
        if (!auth || !login || !register) return;
        const loginError = $("#loginError");
        const registerError = $("#registerError");
        const allUsers = () => [...demoUsers, ...users];
        const open = (registerMode = false, message = "") => { auth.hidden = false; $("#loginCard").hidden = registerMode; $("#registerCard").hidden = !registerMode; (registerMode ? registerError : loginError).textContent = message; };
        window.aviorOpenAuth = open;
        const showGuest = () => {
            auth.hidden = true;
            all("main > section").forEach(section => {
                section.hidden = ["admin", "management", "profile", "errorPage", "clientsManagement"].includes(section.id);
            });
            $("header").hidden = false;
            $("footer").hidden = false;
            const logout = $("#logoutButton"); if (logout) logout.hidden = true;
        };
        const showRole = () => {
            auth.hidden = true;
            const role = currentUser.role;
            all("main > section").forEach(section => { section.hidden = role === "client" ? ["admin", "management", "errorPage"].includes(section.id) : section.id !== (role === "admin" ? "admin" : "management"); });
            $("header").hidden = role !== "client";
            $("footer").hidden = role !== "client";
            document.title = `AVIOR KARTING — ${currentUser.name}`;
            const logout = $("#logoutButton"); if (logout) logout.hidden = false;
            renderAll();
        };
        $("#showRegister")?.addEventListener("click", () => open(true));
        $("#showLogin")?.addEventListener("click", () => open(false));
        $("#cabinetButton")?.addEventListener("click", event => { event.preventDefault(); if (!currentUser) return open(false, "Войдите в аккаунт для продолжения."); $("#profile").hidden = false; $("#profile").scrollIntoView({ behavior: "smooth" }); });
        login.addEventListener("submit", event => {
            event.preventDefault();
            const email = $("#loginEmail").value.trim().toLowerCase();
            const password = $("#loginPassword").value;
            const found = allUsers().find(user => user.email.toLowerCase() === email && user.password === password);
            if (!found) return loginError.textContent = "Неверная электронная почта или пароль.";
            currentUser = { ...found };
            window.currentUser = currentUser;
            if (currentUser.role === "client" && !currentUser.clientId) {
                const existing = collections.clients.getObjs(0, collections.clients.getCount()).find(c => c.phone === currentUser.phone);
                if (existing) currentUser.clientId = existing.id;
            }
            loadClientCart();
            saveSession(); showRole();
        });
        register.addEventListener("submit", event => {
            event.preventDefault();
            const user = { name: $("#registerName").value.trim(), phone: $("#registerPhone").value.trim(), email: $("#registerEmail").value.trim().toLowerCase(), password: $("#registerPassword").value, role: "client" };
            if (!user.name || !user.phone || !user.email || user.password.length < 6) return registerError.textContent = "Заполните все поля (пароль минимум 6 символов).";
            if (allUsers().some(item => item.email.toLowerCase() === user.email)) return registerError.textContent = "Аккаунт с такой почтой уже существует.";
            user.clientId = nextId("CL", collections.clients);
            collections.clients.addObj({ id: user.clientId, createdAt: new Date(), fullName: user.name, phone: user.phone, vipStatusId: null });
            users.push(user); localStorage.setItem(KEYS.users, JSON.stringify(users)); model.save(); register.reset(); open(false, "Аккаунт создан. Теперь войдите.");
        });
        if (currentUser) { loadClientCart(); showRole(); } else showGuest();
        const logout = document.createElement("button"); logout.id = "logoutButton"; logout.className = "auth-logout"; logout.type = "button"; logout.textContent = "Выйти"; logout.hidden = !currentUser; logout.addEventListener("click", () => { currentUser = null; window.currentUser = null; saveSession(); location.reload(); }); document.body.appendChild(logout);
    }

    function bookingPayload(form) {
        const data = new FormData(form);
        const date = data.get("booking-date"); const time = data.get("booking-time");
        if (!data.get("track") || !data.get("kart") || !date || !time) throw new Error("Выберите площадку, карт, дату и время.");
        const dateTime = new Date(`${date}T${time}`);
        if (dateTime.getTime() < Date.now() + 60 * 60 * 1000) throw new Error("Бронирование доступно не раньше чем через 1 час.");
        const trackId = ({ arena: "TR-001", racing: "TR-002", sport: "TR-003" })[data.get("track")] || data.get("track");
        const type = ({ child: "Детский", single: "Одиночный", double: "Для двоих" })[data.get("kart")] || data.get("kart");
        const chosenKart = collections.karts.getObjs(0, collections.karts.getCount()).find(item => item.trackId === trackId && item.type.toLowerCase().includes(type.toLowerCase().split(" ")[0]));
        if (!chosenKart) throw new Error("На выбранной площадке нет подходящего карта.");
        const training = data.get("training") || "none";
        const trainer = data.get("trainer");
        if (training === "individual" && !trainer) throw new Error("Выберите тренера для индивидуального обучения.");
        const basePrice = ({ child: 70, single: 85, double: 100 })[data.get("kart")] || 85;
        const trainingPrice = ({ none: 0, group: 20, individual: 35 })[training] || 0;
        const grossPrice = basePrice + trainingPrice;
        const owner = collections.clients.getObj(clientId());
        const vipStatus = owner?.vipStatusId ? collections.vipStatuses.getObj(owner.vipStatusId) : null;
        const discountPercent = Number(vipStatus?.discountPercent || 0);
        const discount = Math.round(grossPrice * discountPercent / 100);
        return { id: nextId("AV", collections.bookings), createdAt: new Date(), author: currentUser.role, clientId: clientId(), trackId, kartId: chosenKart.id, dateTime, ridesCount: 1, rideDuration: 10, participantsCount: type === "Для двоих" ? 2 : 1, trainingType: training === "none" ? "Без обучения" : training === "individual" ? "Индивидуальное" : "Групповое", trainerId: trainer || null, status: "Ожидает подтверждения", basePrice: grossPrice, vipDiscount: discount, price: grossPrice - discount };
    }

    function setupBooking() {
        const form = $("#bookingForm"); if (!form) return;
        setupBookingCalendar(form);
        const updatePrice = () => {
            const kartType = $("input[name='kart']:checked", form)?.value || "single";
            const training = $("input[name='training']:checked", form)?.value || "none";
            const base = ({ child: 70, single: 85, double: 100 })[kartType] || 85;
            const gross = base + ({ none: 0, group: 20, individual: 35 })[training];
            const owner = collections.clients.getObj(clientId());
            const vipStatus = owner?.vipStatusId ? collections.vipStatuses.getObj(owner.vipStatusId) : null;
            const discountPercent = Number(vipStatus?.discountPercent || 0);
            const discount = Math.round(gross * discountPercent / 100);
            $("#bookingBasePrice").textContent = `${gross} BYN`;
            $("#bookingVipDiscount").textContent = discount ? `−${discount} BYN (${discountPercent}%)` : "0 BYN";
            $("#bookingTotalPrice").textContent = `${gross - discount} BYN`;
        };
        form.addEventListener("change", updatePrice);
        updatePrice();
        const updateTimes = () => {
            const selectedDate = $("input[name='booking-date']:checked", form)?.value;
            const now = new Date();
            all("input[name='booking-time']", form).forEach(input => {
                const slot = selectedDate ? new Date(`${selectedDate}T${input.value}`) : null;
                const passed = Boolean(slot && slot.getTime() <= now.getTime());
                input.disabled = passed;
                input.closest(".time-slot")?.classList.toggle("unavailable", passed);
                if (passed) input.checked = false;
            });
        };
        form.addEventListener("change", event => { if (event.target.name === "booking-date") updateTimes(); });
        updateTimes();
        form.addEventListener("submit", event => { event.preventDefault(); if (!currentUser) return window.aviorOpenAuth?.(false, "Войдите, чтобы оформить бронирование."); try { const booking = bookingPayload(form); const payment = new FormData(form).get("payment"); let active = null; if (payment === "subscription") { active = collections.subscriptions.getObjs(0, collections.subscriptions.getCount()).find(item => item.clientId === clientId() && item.ridesRemaining > 0 && new Date(item.startDate) <= booking.dateTime && new Date(item.endDate) >= booking.dateTime); if (!active) throw new Error("Нет действующего абонемента с доступными заездами."); } if (!model.add("bookings", booking)) throw new Error("Не удалось сохранить бронирование."); if (active) model.edit("subscriptions", active.id, { ridesRemaining: active.ridesRemaining - 1 }); if (payment === "online") model.add("payments", { id: nextId("PAY", collections.payments), clientId: clientId(), amount: booking.price, paymentMethod: "Банковская карта", paymentDate: new Date(), paymentStatus: "Оплачено", targetType: "Booking", targetId: booking.id }); form.reset(); notify(`Бронирование ${booking.id} создано.`); renderAll(); } catch (error) { notify(error.message); } });
    }

    function setupBookingCalendar(form) {
        const grid = $(".calendar-grid", form); const title = $(".calendar-header strong", form); const arrows = all(".calendar-arrow", form); if (!grid || arrows.length < 2) return;
        const now = new Date(); let month = new Date(now.getFullYear(), now.getMonth(), 1); const maxMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const render = () => { const year = month.getFullYear(); const m = month.getMonth(); title.textContent = new Date(year, m, 1).toLocaleDateString("ru-RU", { month: "long", year: "numeric" }); all(".calendar-day, .calendar-empty", grid).forEach(node => node.remove()); const first = new Date(year, m, 1).getDay(); const offset = first === 0 ? 6 : first - 1; for (let i = 0; i < offset; i++) grid.insertAdjacentHTML("beforeend", '<span class="calendar-empty"></span>'); const days = new Date(year, m + 1, 0).getDate(); for (let day = 1; day <= days; day++) { const value = `${year}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`; const disabled = new Date(year, m, day) < new Date(now.getFullYear(), now.getMonth(), now.getDate()); grid.insertAdjacentHTML("beforeend", `<label class="calendar-day${disabled ? " disabled" : ""}"><input type="radio" name="booking-date" value="${value}" ${disabled ? "disabled" : ""}><span>${day}</span></label>`); } arrows[0].disabled = month.getTime() <= new Date(now.getFullYear(), now.getMonth(), 1).getTime(); arrows[1].disabled = month.getTime() >= maxMonth.getTime(); };
        arrows[0].addEventListener("click", () => { if (month > new Date(now.getFullYear(), now.getMonth(), 1)) { month = new Date(month.getFullYear(), month.getMonth() - 1, 1); render(); } }); arrows[1].addEventListener("click", () => { if (month < maxMonth) { month = new Date(month.getFullYear(), month.getMonth() + 1, 1); render(); } }); render();
    }

    function renderBookings() {
        const panel = $("#myBookings"); if (!panel || !currentUser) return;
        let host = $("[data-lab7-bookings]", panel); if (!host) { host = document.createElement("div"); host.dataset.lab7Bookings = "true"; panel.appendChild(host); }
        const mine = collections.bookings.getObjs(0, collections.bookings.getCount()).filter(item => item.clientId === clientId()).sort((a, b) => {
            const aClosed = ["Завершено", "Отменено"].includes(a.status) || new Date(a.dateTime) <= new Date();
            const bClosed = ["Завершено", "Отменено"].includes(b.status) || new Date(b.dateTime) <= new Date();
            if (aClosed !== bClosed) return Number(aClosed) - Number(bClosed);
            return new Date(b.dateTime) - new Date(a.dateTime);
        });
        const filtered = mine.filter(item => (!bookingQuery || `${item.id} ${track(item.trackId)?.name || ""}`.toLowerCase().includes(bookingQuery)) && (bookingStatus === "all" || (bookingStatus === "active" ? !["Завершено", "Отменено"].includes(item.status) : bookingStatus === "completed" ? item.status === "Завершено" : item.status === "Отменено")));
        const page = filtered.slice(0, (bookingPage + 1) * 10);
        all(".managed-booking, .interface-hint", panel).forEach(node => { if (!node.closest("[data-lab7-bookings]")) node.hidden = true; });
        host.innerHTML = page.length ? page.map(item => { const closed = ["Завершено", "Отменено"].includes(item.status) || new Date(item.dateTime) <= new Date(); return `<article class="managed-booking" data-booking-id="${esc(item.id)}"><div class="managed-booking-info"><span class="booking-number">${esc(item.id)}</span><span class="managed-status">${esc(item.status)}</span><h4>${esc(track(item.trackId)?.name || item.trackId)}</h4><p>${esc(fmtDate(item.dateTime))}</p><p>${esc(kart(item.kartId)?.type || item.kartId)} · ${item.rideDuration} минут</p><strong>${item.price} BYN</strong></div><div class="managed-booking-actions">${closed ? '<button type="button" class="view-booking" data-action="view-booking">История заезда</button>' : '<button type="button" class="edit-booking" data-action="edit-booking">Изменить</button><button type="button" class="cancel-booking" data-action="cancel-booking">Отменить</button>'}</div></article>`; }).join("") : "<p>Бронирования не найдены.</p>";
        let more = $("[data-action='load-more-bookings']", panel); if (!more) { more = document.createElement("button"); more.type = "button"; more.className = "filter-button load-more-bookings"; more.dataset.action = "load-more-bookings"; more.textContent = "Показать еще 10"; panel.appendChild(more); } more.hidden = page.length >= filtered.length;
    }

    function setupBookingManagement() {
        const panel = $("#myBookings"); if (!panel) return;
        $(".filter-button", panel)?.addEventListener("click", () => { bookingQuery = ($("#bookingSearch", panel)?.value || "").trim().toLowerCase(); bookingStatus = $("#bookingStatus", panel)?.value || "all"; bookingPage = 0; renderBookings(); });
        panel.addEventListener("click", event => { const button = event.target.closest("[data-action]"); if (!button) return; const card = button.closest("[data-booking-id]"); if (button.dataset.action === "load-more-bookings") return bookingPage++, renderBookings(); if (!card) return; selectedBookingId = card.dataset.bookingId; if (button.dataset.action === "cancel-booking") { const item = collections.bookings.getObj(selectedBookingId); if (!item || ["Завершено", "Отменено"].includes(item.status) || new Date(item.dateTime) <= new Date()) return notify("Это бронирование уже находится в истории."); if (confirm("Отменить бронирование?")) { model.edit("bookings", selectedBookingId, { status: "Отменено" }); renderBookings(); renderProfile(); notify("Бронирование отменено и перенесено в историю."); } } else if (button.dataset.action === "edit-booking") openEditBooking(card); else if (button.dataset.action === "view-booking") openBookingDetails(card); });
        const editForm = $("#editBookingForm"); editForm?.addEventListener("submit", event => { event.preventDefault(); const wrapper = $("#bookingEditForm"); const item = collections.bookings.getObj(wrapper?.dataset.bookingId); if (!item) return; const date = new Date(`${$("#editDate").value}T${$("#editTime").value}`); if (date <= new Date(Date.now() + 3600000)) return notify("Новое время должно быть минимум через час."); model.edit("bookings", item.id, { dateTime: date }); wrapper.hidden = true; renderBookings(); notify("Изменения сохранены."); });
        $("#closeEditForm")?.addEventListener("click", () => { const wrapper = $("#bookingEditForm"); if (wrapper) { wrapper.hidden = true; delete wrapper.dataset.bookingId; } });
    }

    function openEditBooking(card) { const item = collections.bookings.getObj(card.dataset.bookingId); if (!item) return; const panel = $("#bookingEditForm"); if (!panel) return; panel.hidden = false; panel.dataset.bookingId = item.id; const date = new Date(item.dateTime); $("#editDate") && ($("#editDate").value = date.toISOString().slice(0, 10)); $("#editTime") && ($("#editTime").value = date.toTimeString().slice(0, 5)); panel.scrollIntoView({ behavior: "smooth" }); }

    function openBookingDetails(card) {
        const item = collections.bookings.getObj(card.dataset.bookingId || card.dataset.adminBooking); if (!item) return;
        const overlay = document.createElement("div"); overlay.className = "lab7-modal-backdrop";
        overlay.innerHTML = `<section class="lab7-modal" role="dialog" aria-modal="true"><button type="button" class="cart-modal-close" data-close>×</button><span class="section-label">RACE HISTORY</span><h2>История заезда</h2><p><strong>Номер:</strong> ${esc(item.id)}</p><p><strong>Площадка:</strong> ${esc(track(item.trackId)?.name || item.trackId)}</p><p><strong>Дата:</strong> ${esc(fmtDate(item.dateTime))}</p><p><strong>Карт:</strong> ${esc(kart(item.kartId)?.type || item.kartId)}</p><p><strong>Обучение:</strong> ${esc(item.trainingType || "Без обучения")}</p><p><strong>Стоимость:</strong> ${esc(item.price)} BYN</p><div class="lab7-modal-actions"><button type="button" data-close>Закрыть</button></div></section>`;
        document.body.appendChild(overlay); all("[data-close]", overlay).forEach(button => button.addEventListener("click", () => overlay.remove()));
    }

    function setupShop() {
        const shop = $("#shop"); if (!shop) return;
        const products = { "AVIOR RACE HELMET": ["EQ-001", 320], "AVIOR GRIP GLOVES": ["EQ-002", 85], "AVIOR RACING SUIT": ["EQ-003", 450], "AVIOR PROTECT SET": ["EQ-004", 160] };
        all(".product-card", shop).forEach(card => { if (!$(".equipment-size", card)) { const select = document.createElement("select"); select.className = "equipment-size"; select.innerHTML = "<option value=''>Размер</option><option>S</option><option>M</option><option>L</option><option>XL</option>"; $(".product-bottom", card)?.prepend(select); } });
        shop.addEventListener("click", event => { const button = event.target.closest(".add-to-cart"); if (button) { if (!currentUser) return window.aviorOpenAuth?.(false, "Войдите, чтобы добавить товар в корзину."); const card = button.closest(".product-card"); const name = $("h4", card)?.textContent.trim(); const size = $(".equipment-size", card)?.value; if (!size) return notify("Выберите размер экипировки."); if (!products[name]) return; const [id, price] = products[name]; const line = cart.find(item => item.id === id && item.size === size); if (line) line.quantity++; else cart.push({ id, name, price, size, quantity: 1 }); saveCart(); renderCart(); notify(`${name} (${size}) добавлен в корзину.`); return; } if (event.target.closest(".shop-cart")) { if (!currentUser) return window.aviorOpenAuth?.(false, "Войдите, чтобы открыть корзину."); openCartModal(); } });
        renderCart();
    }
    function renderCart() { const cartNode = $(".shop-cart"); if (cartNode) cartNode.hidden = !currentUser; const node = $(".shop-cart strong"); if (node) node.textContent = cart.reduce((sum, item) => sum + item.quantity, 0); }

    function openCartModal() {
        const overlay = document.createElement("div");
        overlay.className = "lab7-modal-backdrop cart-modal-backdrop";
        overlay.innerHTML = `<section class="lab7-modal cart-modal" role="dialog" aria-modal="true"><button type="button" class="cart-modal-close" aria-label="Закрыть">×</button><span class="section-label">AVIOR RACING EQUIPMENT</span><h2>Моя корзина</h2><div class="cart-lines"></div><div class="cart-modal-footer"><strong class="cart-total"></strong><button type="button" class="cart-checkout">Оформить покупку</button></div></section>`;
        document.body.appendChild(overlay);
        const lines = $(".cart-lines", overlay);
        const totalNode = $(".cart-total", overlay);
        const redraw = () => {
            lines.innerHTML = cart.length ? cart.map((item, index) => `<div class="cart-line" data-cart-index="${index}"><div><strong>${esc(item.name)}</strong><small>Размер: ${esc(item.size || "не указан")} · ${item.price} BYN за шт.</small></div><div class="cart-line-controls"><button type="button" data-cart-minus>−</button><span>${item.quantity}</span><button type="button" data-cart-plus>+</button><button type="button" class="cart-remove" data-cart-remove>Удалить</button></div></div>`).join("") : "<p class=\"cart-empty\">Корзина пуста.</p>";
            const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
            totalNode.textContent = `Итого: ${total} BYN`;
            $(".cart-checkout", overlay).disabled = !cart.length;
        };
        redraw();
        $(".cart-modal-close", overlay).addEventListener("click", () => overlay.remove());
        overlay.addEventListener("click", event => {
            if (event.target === overlay) return overlay.remove();
            const line = event.target.closest("[data-cart-index]");
            if (!line) return;
            const item = cart[Number(line.dataset.cartIndex)];
            if (!item) return;
            if (event.target.closest("[data-cart-plus]")) item.quantity++;
            if (event.target.closest("[data-cart-minus]")) item.quantity--;
            if (event.target.closest("[data-cart-remove]") || item.quantity <= 0) cart = cart.filter(entry => entry.id !== item.id);
            saveCart(); renderCart(); redraw();
        });
        $(".cart-checkout", overlay).addEventListener("click", () => {
            const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
            const payment = { id: nextId("PAY", collections.payments), clientId: clientId(), amount: total, paymentMethod: "Банковская карта", paymentDate: new Date(), paymentStatus: "Оплачено", targetType: "Equipment", targetId: cart.map(item => item.id).join(",") };
            if (!model.add("payments", payment)) return notify("Не удалось оформить покупку.");
            cart = []; saveCart(); renderCart(); overlay.remove(); notify("Покупка экипировки оформлена.");
        });
    }

    function renderProfile() {
        const id = clientId();
        const client = id ? collections.clients.getObj(id) : null;
        const mine = collections.bookings.getObjs(0, collections.bookings.getCount()).filter(item => item.clientId === id);
        const isCompleted = item => ["Завершено", "Р—Р°РІРµСЂС€РµРЅРѕ"].includes(item.status);
        const completed = mine.filter(isCompleted);
        const upcoming = mine.find(item => !["Завершено", "Р—Р°РІРµСЂС€РµРЅРѕ", "Отменено", "РћС‚РјРµРЅРµРЅРѕ"].includes(item.status) && new Date(item.dateTime) > new Date());
        const status = $(".profile-status");
        if (status) status.innerHTML = `<span class="status-dot"></span>${client?.vipStatusId ? "VIP CLIENT" : "REGULAR CLIENT"}`;
        const welcome = $(".welcome-text h3");
        if (welcome) welcome.textContent = client?.fullName || currentUser?.name || "AVIOR CLIENT";
        const vip = $(".vip-card");
        if (vip) vip.hidden = !client?.vipStatusId;
        const upcomingPanel = $(".upcoming-panel");
        if (upcomingPanel) upcomingPanel.hidden = !upcoming;
        const progressPanel = $(".vip-progress-panel");
        if (progressPanel) progressPanel.hidden = !client?.vipStatusId;
        const membershipPanel = $("[data-membership-status]");
        const activeSubscription = collections.subscriptions.getObjs(0, collections.subscriptions.getCount()).filter(item => item.clientId === id && item.ridesRemaining > 0 && new Date(item.endDate) >= new Date()).sort((a, b) => new Date(a.endDate) - new Date(b.endDate))[0];
        if (membershipPanel) membershipPanel.innerHTML = activeSubscription ? `<strong>Абонемент активен</strong><span>Осталось заездов: ${activeSubscription.ridesRemaining} из ${activeSubscription.ridesTotal}</span><span>Действует до: ${esc(new Date(activeSubscription.endDate).toLocaleDateString("ru-RU"))}</span>` : "<strong>Активного абонемента нет</strong><span>Купите абонемент, чтобы оплачивать заезды абонементом.</span>";
        const stats = all(".profile-stats .stat-value");
        if (stats[0]) stats[0].textContent = String(completed.length);
        if (stats[1]) stats[1].innerHTML = `${(completed.reduce((sum, item) => sum + Number(item.rideDuration || 0), 0) / 60).toFixed(1)} <small>h</small>`;
        if (stats[2]) stats[2].textContent = "0";
        if (stats[3]) stats[3].textContent = client?.vipStatusId ? "VIP" : "REGULAR";
        const history = $(".history-list");
        if (history) history.innerHTML = completed.length ? completed.slice(0, 10).map(item => `<div class="history-item"><div class="history-info"><strong>${esc(track(item.trackId)?.name || item.trackId)}</strong><small>${esc(kart(item.kartId)?.type || item.kartId)} · ${item.rideDuration || 0} min</small></div><div class="history-date"><strong>${esc(new Date(item.dateTime).toLocaleDateString("ru-RU"))}</strong><small>${esc(new Date(item.dateTime).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }))}</small></div><span class="history-result">COMPLETED</span></div>`).join("") : "<p>История заездов пока пуста.</p>";
        renderPaymentHistory(id, mine);
    }

    function renderPaymentHistory(id, bookings) {
        const panel = $("[data-payment-history]"); if (!panel) return;
        const bookingIds = new Set(bookings.map(item => item.id));
        const payments = collections.payments.getObjs(0, collections.payments.getCount()).filter(item => bookingIds.has(item.targetId) || item.clientId === id).sort((a, b) => new Date(b.paymentDate || b.createdAt) - new Date(a.paymentDate || a.createdAt));
        const labels = { Booking: "Бронирование заезда", Subscription: "Покупка абонемента", Equipment: "Покупка экипировки" };
        panel.innerHTML = payments.length ? payments.slice(0, 20).map(item => `<div class="payment-history-row"><span>${esc(item.id)}</span><span>${esc(labels[item.targetType] || item.targetType || "Платёж")}</span><span>${esc(new Date(item.paymentDate || item.createdAt).toLocaleDateString("ru-RU"))}</span><strong>${esc(item.amount)} BYN</strong><em>${esc(item.paymentStatus || "Оплачено")}</em></div>`).join("") : "<p>Платежей пока нет.</p>";
    }

    function setupPhoneOrders() {
        const form = $("#phoneOrderForm"); if (!form) return;
        const trainingSelect = $("#phone-training", form);
        const toggleTrainer = () => {
            const select = $("#phone-trainer", form);
            const individual = trainingSelect.value === "individual";
            select.hidden = !individual;
            select.disabled = !individual;
            select.required = individual;
            select.previousElementSibling.hidden = !individual;
            if (!individual) select.value = "";
        };
        trainingSelect.addEventListener("change", toggleTrainer);
        form.addEventListener("reset", () => setTimeout(toggleTrainer, 0));
        toggleTrainer();
        const clientSelect = $("#phone-client", form); if (clientSelect) { collections.clients.getObjs(0, collections.clients.getCount()).forEach(client => clientSelect.insertAdjacentHTML("beforeend", `<option value="${esc(client.id)}">${esc(client.fullName)} · ${esc(client.phone)}</option>`)); clientSelect.addEventListener("change", () => { const client = collections.clients.getObj(clientSelect.value); if (client) { $("#phone-name", form).value = client.fullName; $("#phone-number", form).value = client.phone; } }); }
        const trainerSelect = $("#phone-trainer", form); if (trainerSelect) collections.trainers.getObjs(0, collections.trainers.getCount()).forEach(trainer => trainerSelect.insertAdjacentHTML("beforeend", `<option value="${esc(trainer.id)}">${esc(trainer.fullName)}</option>`));
        const minDate = new Date(); $("#phone-date", form).min = minDate.toISOString().slice(0, 10); $("#phone-date", form).addEventListener("change", () => { $("#phone-time", form).min = $("#phone-date", form).value === minDate.toISOString().slice(0, 10) ? minDate.toTimeString().slice(0, 5) : "00:00"; });
        form.addEventListener("submit", event => {
            event.preventDefault();
            if (currentUser?.role !== "admin") return notify("Телефонные заказы доступны администратору.");
            const name = $("#phone-name", form).value.trim(); const phone = $("#phone-number", form).value.trim();
            const date = $("#phone-date", form).value; const time = $("#phone-time", form).value;
            if (!name || !phone || !date || !time) return notify("Заполните ФИО, телефон, дату и время.");
            const requestedDate = new Date(`${date}T${time}`); if (requestedDate <= new Date(Date.now() + 3600000)) return notify("Заказ по телефону можно оформить минимум за час до заезда.");
            const selectedClientId = $("#phone-client", form)?.value; let client = selectedClientId && selectedClientId !== "new" ? collections.clients.getObj(selectedClientId) : collections.clients.getObjs(0, collections.clients.getCount()).find(item => item.phone === phone);
            if (!client) { client = { id: nextId("CL", collections.clients), createdAt: new Date(), fullName: name, phone, vipStatusId: null }; if (!model.add("clients", client)) return notify("Не удалось создать клиента."); }
            const trackName = $("#phone-arena", form).value; const trackId = collections.tracks.getObjs(0, collections.tracks.getCount()).find(item => item.name === trackName)?.id || "TR-001";
            const kartType = $("#phone-kart", form).value; const chosenKart = collections.karts.getObjs(0, collections.karts.getCount()).find(item => item.trackId === trackId && item.type === kartType) || collections.karts.getObjs(0, collections.karts.getCount()).find(item => item.trackId === trackId);
            const paymentMethod = $("#phone-payment", form)?.value || "Предоплата"; const subscriptionPayment = paymentMethod.toLowerCase().includes("абонемент"); const activeSubscription = subscriptionPayment ? collections.subscriptions.getObjs(0, collections.subscriptions.getCount()).find(item => item.clientId === client.id && Number(item.ridesRemaining) > 0 && new Date(item.startDate) <= requestedDate && new Date(item.endDate) >= requestedDate) : null; if (subscriptionPayment && !activeSubscription) return notify("У клиента нет действующего абонемента с доступными заездами."); const training = $("#phone-training", form)?.value || "none"; const trainerId = training === "individual" ? $("#phone-trainer", form)?.value : null; if (training === "individual" && !trainerId) return notify("Выберите тренера для индивидуального обучения."); const booking = { id: nextId("AV", collections.bookings), createdAt: new Date(), author: "admin", clientId: client.id, trackId, kartId: chosenKart?.id || "K-001", dateTime: requestedDate, ridesCount: 1, rideDuration: 10, participantsCount: kartType === "Для двоих" ? 2 : 1, trainingType: training === "individual" ? "Индивидуальное" : training === "group" ? "Групповое" : "Без обучения", trainerId, status: "Подтверждено", price: (kartType === "Для двоих" ? 100 : kartType === "Детский" ? 70 : 85) + (training === "individual" ? 35 : training === "group" ? 20 : 0) };
            model.add("bookings", booking); if (activeSubscription) model.edit("subscriptions", activeSubscription.id, { ridesRemaining: Number(activeSubscription.ridesRemaining) - 1 }); form.reset(); if (clientSelect) clientSelect.value = "new"; notify(`Телефонный заказ ${booking.id} создан.`); renderAdmin();
        });
    }

    function setupSubscriptions() {
        const form = $("#subscriptionForm"); if (!form) return;
        form.addEventListener("submit", event => { event.preventDefault(); if (!currentUser) return window.aviorOpenAuth?.(false, "Войдите, чтобы оформить абонемент."); const days = Number($("[name='validityDays']", form).value || 30); const total = Number($("[name='ridesTotal']", form).value || 5); const start = new Date(); const end = new Date(start.getTime() + days * 86400000); const subscription = { id: nextId("SUB", collections.subscriptions), createdAt: new Date(), clientId: clientId(), validityDays: days, ridesTotal: total, ridesRemaining: total, price: total * 40, startDate: start, endDate: end }; model.add("subscriptions", subscription); model.add("payments", { id: nextId("PAY", collections.payments), clientId: clientId(), amount: subscription.price, paymentMethod: "Банковская карта", paymentDate: new Date(), paymentStatus: "Оплачено", targetType: "Subscription", targetId: subscription.id }); notify(`Абонемент ${subscription.id} оформлен.`); renderProfile(); });
    }

    const STATUS = { pending: "Ожидает подтверждения", confirmed: "Подтверждено", cancelled: "Отменено", completed: "Завершено" };
    function statusType(value) { const text=String(value||"").toLowerCase(); if(/ожид|рћр¶|рџ¶/.test(text)) return "pending"; if(/подтверж|рџѕ|рџрѕ|рџџ/.test(text)) return "confirmed"; if(/отмен|рћс‚/.test(text)) return "cancelled"; if(/заверш|р—р°|р—р/.test(text)) return "completed"; return "other"; }
    const legacyBytes = new Map();
    for (let byte = 0; byte < 256; byte++) legacyBytes.set(new TextDecoder("windows-1251").decode(Uint8Array.of(byte)), byte);
    legacyBytes.set("\u0098", 152);
    function displayText(value) {
        let text = String(value ?? "");
        // Repair reversible UTF-8 text that was accidentally read as Windows-1251.
        for (let pass = 0; pass < 3; pass++) {
            const repaired = text.replace(/[^\x00-\x7f]+/g, part => {
                try {
                    const bytes = Array.from(part, character => {
                        if (!legacyBytes.has(character)) throw new Error("Not legacy text");
                        return legacyBytes.get(character);
                    });
                    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bytes));
                } catch (_) { return part; }
            });
            if (repaired === text) break;
            text = repaired;
        }
        return text;
    }
    function repairStoredText() {
        let changed = false;
        Object.values(collections).forEach(collection => {
            collection.getObjs(0, collection.getCount()).forEach(item => {
                const updates = {};
                Object.entries(item).forEach(([key, value]) => {
                    if (typeof value !== "string") return;
                    const repaired = displayText(value);
                    if (repaired !== value) updates[key] = repaired;
                });
                if (Object.keys(updates).length) { collection.editObj(item.id, updates); changed = true; }
            });
        });
        if (changed) model.save();
    }
    function renderAll() { if(currentUser?.role === "client") { $("#profile") && ($("#profile").hidden=false); renderBookings(); renderProfile(); renderCart(); } if(currentUser?.role === "admin") renderAdmin(); if(currentUser?.role === "director") renderDirector(); window.refreshClientsView?.(); }
    function renderAdmin() {
        const section=$("#admin"); if(!section) return; const bookings=collections.bookings.getObjs(0,collections.bookings.getCount()).slice().sort((a,b)=>{ const priority={pending:0,confirmed:1,cancelled:2,completed:3}; const groupA=priority[statusType(a.status)] ?? 4; const groupB=priority[statusType(b.status)] ?? 4; return groupA-groupB || new Date(b.dateTime)-new Date(a.dateTime); }); const pending=bookings.filter(item=>{const type=statusType(item.status); return type==="pending" || (type==="other" && new Date(item.dateTime)>new Date());}); const stat=all(".admin-stat strong",section); if(stat[0]) stat[0].textContent=bookings.length; if(stat[1]) stat[1].textContent=pending.length; renderAdminData(section); const host=$("[data-admin-bookings]",section); if(!host) return; all(".order-card",section).forEach(card=>{if(!card.closest("[data-admin-bookings]")) card.hidden=true;}); const query=$("#orderSearch",section)?.value.trim().toLowerCase()||""; const status=$("#orderStatus",section)?.value||"all"; const date=$("#orderDate",section)?.value||""; const trackId=$("#orderTrack",section)?.value||"all"; const filtered=bookings.filter(item=>{const client=collections.clients.getObj(item.clientId); const type=statusType(item.status); const text=`${item.id} ${client?.fullName||""} ${client?.phone||""}`.toLowerCase(); return (!query||text.includes(query))&&(status==="all"||status==="new"&&type==="pending"||status==="confirmed"&&type==="confirmed"||status==="cancelled"&&type==="cancelled"||status==="completed"&&type==="completed")&&(!date||new Date(item.dateTime).toISOString().slice(0,10)===date)&&(trackId==="all"||item.trackId===trackId);}); host.innerHTML=filtered.length?filtered.map(item=>{const client=collections.clients.getObj(item.clientId); const type=statusType(item.status); const terminal=type==="completed"||type==="cancelled"||new Date(item.dateTime)<=new Date(); const actions=terminal?`<button type="button" class="admin-action" data-admin-action="history">История</button>`:type==="pending"?`<button type="button" class="admin-action" data-admin-action="confirm">Подтвердить</button><button type="button" class="admin-action admin-danger" data-admin-action="cancel">Отменить</button>`:type==="confirmed"?`<button type="button" class="admin-action admin-danger" data-admin-action="cancel">Отменить</button>`:`<span class="admin-muted">История</span>`; return `<article class="order-card" data-admin-booking="${esc(item.id)}"><div class="order-top"><div><strong>${esc(item.id)} · ${esc(client?.fullName||"Клиент")}</strong><span>${esc(client?.phone||"")}</span></div><span class="order-status">${esc(displayText(item.status))}</span></div><div class="order-details"><span>${esc(fmtDate(item.dateTime))}</span><span>${esc(track(item.trackId)?.name||item.trackId)}</span><span>${esc(displayText(item.trainingType||"Без обучения"))}</span></div><div class="order-bottom"><span>${esc(item.price||0)} BYN</span><div class="admin-actions">${actions}</div></div></article>`;}).join(""):"<p>Бронирования не найдены.</p>";
    }
    function setupAdminFilters() { const section=$("#admin"); if(!section) return; ["#orderSearch","#orderStatus","#orderDate","#orderTrack"].forEach(selector=>{const node=$(selector,section); node?.addEventListener("input",renderAdmin); node?.addEventListener("change",renderAdmin);}); $("#resetFilters",section)?.addEventListener("click",()=>{["#orderSearch","#orderDate"].forEach(selector=>{const node=$(selector,section);if(node)node.value="";});["#orderStatus","#orderTrack"].forEach(selector=>{const node=$(selector,section);if(node)node.value="all";});renderAdmin();}); section.addEventListener("click",event=>{const button=event.target.closest("[data-admin-action]"),card=event.target.closest("[data-admin-booking]");if(!button||!card||button.disabled)return;const item=collections.bookings.getObj(card.dataset.adminBooking),type=item&&statusType(item.status);if(!item)return;if(button.dataset.adminAction==="history"){openBookingDetails(card);return;}if(button.dataset.adminAction==="confirm"){if(type!=="pending")return notify("Это бронирование уже нельзя подтвердить.");model.edit("bookings",item.id,{status:STATUS.confirmed});}else if(button.dataset.adminAction==="cancel"){if(type==="cancelled"||type==="completed")return notify("Это бронирование уже завершено.");model.edit("bookings",item.id,{status:STATUS.cancelled});}renderAll();}); }    function renderAdminData(section) {
        const rows = (name, render) => {
            const host = $(`[data-admin-${name}]`, section);
            const items = collections[name].getObjs(0, collections[name].getCount());
            if (host) host.innerHTML = items.length ? items.map(render).join("") : "<p>Записей пока нет.</p>";
        };
        rows("payments", item => `<div class="admin-data-row"><strong>${esc(item.id)} · ${esc(item.amount)} BYN</strong><span>${esc(item.paymentStatus)} · ${esc(item.targetType)}</span><span>${esc(item.clientId || collections.bookings.getObj(item.targetId)?.clientId || "")} · ${esc(fmtDate(item.paymentDate || item.createdAt))}</span></div>`);
        rows("subscriptions", item => `<div class="admin-data-row"><strong>${esc(item.id)} · ${esc(item.clientId)}</strong><span>Осталось заездов: ${esc(item.ridesRemaining)} из ${esc(item.ridesTotal)}</span><span>Действует до ${esc(fmtDate(item.endDate))}</span></div>`);
        rows("trainers", item => `<div class="admin-data-row"><strong>${esc(item.fullName)}</strong><span>${esc(item.specialization || "Тренер")} · ${esc(item.id)}</span></div>`);
    }
    function setupClientModal() {
        window.openClientForm = client => {
            const overlay = document.createElement("div");
            overlay.className = "lab7-modal-backdrop";
            overlay.innerHTML = `<form class="lab7-modal"><h2>${client ? "Edit client" : "Add client"}</h2><label>Full name<input name="fullName" required value="${esc(client?.fullName || "")}"></label><label>Phone<input name="phone" required value="${esc(client?.phone || "")}"></label>${client ? '<label>VIP status<select name="vipStatusId"><option value="">Regular</option><option value="VIP-001">VIP-001</option><option value="VIP-002">VIP-002</option></select></label>' : '<p class="form-note">New clients receive regular status.</p>'}<div class="lab7-modal-actions"><button type="submit">Save</button><button type="button" data-close>Cancel</button></div></form>`;
            document.body.appendChild(overlay);
            const form = $("form", overlay);
            $("[data-close]", overlay).addEventListener("click", () => overlay.remove());
            form.addEventListener("submit", event => {
                event.preventDefault();
                const data = new FormData(form);
                const values = { fullName: data.get("fullName").trim(), phone: data.get("phone").trim(), vipStatusId: client ? (data.get("vipStatusId") || null) : null };
                const ok = client ? model.edit("clients", client.id, values) : model.add("clients", { id: nextId("CL", collections.clients), createdAt: new Date(), ...values });
                if (ok) { overlay.remove(); window.refreshClientsView?.(); notify(client ? "Client updated." : "Client added."); } else notify("Check client data.");
            });
        };
    }
    function renderDirectorReport() {
        const section = $("#management"); if (!section) return;
        const startInput = $("#reportStart", section), endInput = $("#reportEnd", section), trackInput = $("#reportTrack", section);
        const start = new Date(`${startInput.value}T00:00:00`), end = new Date(`${endInput.value}T23:59:59.999`);
        const allBookings = collections.bookings.getObjs(0, collections.bookings.getCount());
        const bookings = allBookings.filter(item => (!trackInput.value || trackInput.value === "all" || item.trackId === trackInput.value));
        const completed = Report.getBookingsForPeriod(bookings, start, end);
        const hours = completed.reduce((sum, item) => sum + Number(item.rideDuration || 0) * Number(item.ridesCount || 1), 0) / 60;
        const cards = all(".management-card strong", section);
        if (cards[0]) cards[0].firstChild.textContent = hours.toFixed(1);
        if (cards[1]) cards[1].firstChild.textContent = (completed.length ? hours / completed.length : 0).toFixed(1);
        if (cards[2]) cards[2].textContent = String(completed.reduce((sum, item) => sum + Number(item.participantsCount || 1), 0));
        if (cards[3]) cards[3].textContent = String(Report.getUniqueClients(bookings, start, end));
        const period = $(".chart-period", section); if (period) period.textContent = `${startInput.value} — ${endInput.value}`;
        const chart = $("[data-report-chart]", section); if (chart) {
            chart.innerHTML = completed.length ? completed.reduce((map, item) => { map[item.trackId] = (map[item.trackId] || 0) + Number(item.rideDuration || 0) * Number(item.ridesCount || 1); return map; }, {}) && Object.entries(completed.reduce((map, item) => { map[item.trackId] = (map[item.trackId] || 0) + Number(item.rideDuration || 0) * Number(item.ridesCount || 1); return map; }, {})).map(([id, minutes]) => `<div class="chart-day"><div class="chart-bars"><i style="height:${Math.min(100, minutes / 2)}%"></i></div><span>${esc(track(id)?.name || id)}</span></div>`).join("") : "<p>Нет завершённых занятий за период.</p>";
        }
        all("[data-report-location]", section).forEach(node => { const minutes = completed.filter(item => item.trackId === node.dataset.reportLocation).reduce((sum, item) => sum + Number(item.rideDuration || 0) * Number(item.ridesCount || 1), 0); const value = Math.min(100, Math.round(minutes / 2)); const percent = node.querySelector(".location-metric-heading span"), bar = node.querySelector(".metric-track i"), note = node.querySelector("small"); if (percent) percent.textContent = `${value}%`; if (bar) bar.style.width = `${value}%`; if (note) note.textContent = `${(minutes / 60).toFixed(1)} ч работы`; });
    }
    function renderDirector() {
        const section = $("#management"); if (!section) return;
        const form = $("#directorReportForm", section); const today = new Date(); const monthAgo = new Date(today.getFullYear(), today.getMonth() - 2, 1);
        if (!$("#reportStart", section).value) $("#reportStart", section).value = monthAgo.toISOString().slice(0, 10);
        if (!$("#reportEnd", section).value) $("#reportEnd", section).value = today.toISOString().slice(0, 10);
        if (!form.dataset.bound) { form.dataset.bound = "true"; form.addEventListener("submit", event => { event.preventDefault(); const error = $("#reportError", section); const start = new Date(`${$("#reportStart", section).value}T00:00:00`), end = new Date(`${$("#reportEnd", section).value}T23:59:59.999`); if (!$("#reportStart", section).value || !$("#reportEnd", section).value || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) { error.textContent = "Укажите корректные даты."; return; } if (start > end) { error.textContent = "Дата начала не может быть позже даты окончания."; return; } error.textContent = ""; renderDirectorReport(); }); }
        renderDirectorReport();
    }

    document.addEventListener("DOMContentLoaded", () => { repairStoredText(); repairBookingDate(); ensureDemoClientHistory(); ensureDemoReportData(); setupAuth(); setupBooking(); setupBookingManagement(); setupShop(); setupPhoneOrders(); setupSubscriptions(); setupAdminFilters(); setupClientModal(); });
}());












