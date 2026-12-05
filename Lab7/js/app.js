(function () {
    "use strict";
    
    function getCurrentUser() {
        return window.currentUser || null;
    }
    
    function isAdmin() {
        const currentUser = getCurrentUser();
        return currentUser !== null && currentUser.role === "admin";
    }

    function saveAllCollections() {
        kartingModel.save();
    }
    
    const clientsCollection = new Collection(clientsData, {
        requiredFields: ["id", "createdAt", "fullName", "phone"],
        fields: ["id", "createdAt", "fullName", "phone", "vipStatusId"],
        immutableFields: ["id", "createdAt"],
        validators: {
            id: value => typeof value === "string",
            createdAt: value => value instanceof Date && !isNaN(value.getTime()),
            fullName: value => typeof value === "string" && value.trim().length > 0,
            phone: value => typeof value === "string" && /^\+?\d{10,15}$/.test(value),
            vipStatusId: value => value === null || typeof value === "string"
        }
    });

    const kartingModel = new KartingModel({
        clients: clientsCollection,
        tracks: new Collection(tracksData),
        karts: new Collection(kartsData),
        trainers: new Collection(trainersData),
        bookings: new Collection(bookingsData),
        subscriptions: new Collection(subscriptionsData),
        vipStatuses: new Collection(vipStatusesData),
        equipment: new Collection(equipmentData),
        payments: new Collection(paymentsData)
    });

    // Expose the application model to the dedicated controller without
    // leaking the individual collections as separate globals.
    window.aviorModel = kartingModel;
    window.aviorCollections = kartingModel.collections;

    // Проверяем, были ли данные сохранены ранее
    const hasSavedData = localStorage.getItem("aviorKartingData") !== null;

    // Восстанавливаем сохранённые данные
    const restoreResult = kartingModel.restore();

    console.log("Результат восстановления:", restoreResult);

    // Сохраняем начальные данные, если хранилище пустое.
    // Если восстановление успешно, записываем все коллекции.
    if (restoreResult || !hasSavedData) {
        saveAllCollections();
    } else {
        console.error(
            "Восстановление не удалось. Сохранённые данные не перезаписаны."
        );
    }

    const clientView = new ClientView("clientsContainer");

    let currentFilter = "all";
    let currentSearch = "";
    
    function getClients() {
        let clients = clientsCollection.getObjs(
            0,
            clientsCollection.getCount()
        );
        
        if (currentFilter === "vip") {
            clients = clients.filter(client => Boolean(client.vipStatusId));
        }
        
        if (currentFilter === "regular") {
            clients = clients.filter(client => !client.vipStatusId);
        }
        
        if (currentSearch) {
            const query = currentSearch.toLocaleLowerCase("ru");
            
            clients = clients.filter(client => {
                const searchableText = [
                    client.id,
                    client.fullName,
                    client.phone,
                    client.vipStatusId || ""
                ].join(" ").toLocaleLowerCase("ru");
                
                return searchableText.includes(query);
            });
        }
        
        return clients;
    }

    function getStats() {
        const clients = clientsCollection.getObjs(
            0,
            clientsCollection.getCount()
        );
        
        const vipCount = clients.filter(
            client => Boolean(client.vipStatusId)
        ).length;
        
        return {
            total: clients.length,
            vip: vipCount,
            regular: clients.length - vipCount
        };
    }
    
    function updateView() {
        clientView.render(
            getClients(),
            isAdmin() ? getCurrentUser().name : null,
            getStats(),
            currentFilter,
            currentSearch
        );
    }
    
    function addObj(obj) {
        if (!isAdmin()) {
            console.warn("Для добавления клиента необходима авторизация.");
            return false;
        }
        
        const result = clientsCollection.addObj(obj);
        
        if (result) {
            saveAllCollections();
            updateView();
            console.log("Клиент добавлен.");
        } else {
            console.warn("Не удалось добавить клиента. Проверьте данные и ID.");
        }
        
        return result;
    }
    
    function removeObj(id) {
        if (!isAdmin()) {
            console.warn("Для удаления клиента необходима авторизация.");
            return false;
        }
        
        const result = clientsCollection.removeObj(id);
        
        if (result) {
            saveAllCollections();
            updateView();
            console.log("Клиент удалён.");
        } else {
            console.warn("Клиент не найден или не удалось его удалить.");
        }
        
        return result;
    }
    
    function editObj(id, changes) {
        if (!isAdmin()) {
            console.warn("Для редактирования необходима авторизация.");
            return false;
        }
        
        const result = clientsCollection.editObj(id, changes);
        
        if (result) {
            saveAllCollections();
            updateView();
            console.log("Данные клиента изменены.");
        } else {
            console.warn("Не удалось изменить данные клиента.");
        }
        
        return result;
    }
    
    function filterClients(filter) {
        const allowedFilters = ["all", "vip", "regular"];
        
        if (!allowedFilters.includes(filter)) {
            console.warn("Доступные фильтры: all, vip, regular");
            return false;
        }
        
        currentFilter = filter;
        updateView();
        
        return true;
    }
    
    function searchClients(query) {
        if (typeof query !== "string") {
            console.warn("Поисковый запрос должен быть строкой.");
            return false;
        }
        
        currentSearch = query.trim();
        updateView();
        
        return true;
    }
    
    window.addObj = addObj;
    window.removeObj = removeObj;
    window.editObj = editObj;
    window.filterClients = filterClients;
    window.searchClients = searchClients;
    window.getClients = getClients;
    window.refreshClientsView = updateView;
    
    // Генерация последовательного ID клиента
    function generateClientId() {
        const clients = clientsCollection.getObjs(
            0,
            clientsCollection.getCount()
        );
        
        const numbers = clients.map(client => {
            const match = client.id.match(/^CL-(\\d+)$/);
            return match ? Number(match[1]) : 0;
        });
        
        const nextNumber = Math.max(0, ...numbers) + 1;
        
        return "CL-" + String(nextNumber).padStart(3, "0");
    }
    
    // Делегирование событий для кнопок клиентов
    const clientsContainer = document.getElementById("clientsContainer");
    
    clientsContainer.addEventListener("click", function (event) {
        const button = event.target.closest("button[data-action]");
        
        if (!button || !clientsContainer.contains(button)) {
            return;
        }
        
        const action = button.dataset.action;
        
        // Добавление клиента
        if (action === "add-client") {
            if (!isAdmin()) {
                return;
            }

            if (typeof window.openClientForm === "function") {
                window.openClientForm();
                return;
            }
            
            const fullName = prompt("Введите ФИО клиента:");
            if (fullName === null) return;
            
            const phone = prompt("Введите телефон клиента:");
            if (phone === null) return;
            
            const id = generateClientId();
            
            addObj({
                id: id,
                createdAt: new Date(),
                fullName: fullName.trim(),
                phone: phone.trim(),
                vipStatusId: null
            });
            
            return;
        }
        
        // Удаление клиента
        if (action === "delete-client") {
            if (!isAdmin()) {
                return;
            }
            
            const row = button.closest("[data-client-id]");
            if (!row) return;
            
            const clientId = row.dataset.clientId;
            const client = clientsCollection.getObj(clientId);
            
            if (!client) return;
            
            const confirmed = confirm(
                `Удалить клиента ${client.fullName}?`
            );
            
            if (confirmed) {
                removeObj(clientId);
            }
            
            return;
        }

        if (action === "edit-client") {
            if (!isAdmin()) return;
            const row = button.closest("[data-client-id]");
            const client = row && clientsCollection.getObj(row.dataset.clientId);
            if (!client) return;
            if (typeof window.openClientForm === "function") {
                window.openClientForm(client);
                return;
            }
            const fullName = prompt("Введите ФИО клиента:", client.fullName);
            if (fullName === null) return;
            const phone = prompt("Введите телефон клиента:", client.phone);
            if (phone === null) return;
            editObj(client.id, { fullName: fullName.trim(), phone: phone.trim() });
            return;
        }

        if (action === "filter-clients") {
            filterClients(button.value);
        }

        if (action === "apply-search") {
            const input = clientsContainer.querySelector("[data-action='search-clients']");
            searchClients(input ? input.value : "");
        }
    });

    clientsContainer.addEventListener("change", function (event) {
        if (event.target.matches("[data-action='filter-clients']")) filterClients(event.target.value);
    });

    clientsContainer.addEventListener("keydown", function (event) {
        if (event.target.matches("[data-action='search-clients']") && event.key === "Enter") {
            event.preventDefault();
            searchClients(event.target.value);
        }
    });
    
    updateView();
    
    console.log("AVIOR: управление клиентами загружено.");
    console.log(
        "Доступные функции: addObj, removeObj, editObj, filterClients, searchClients, getClients"
    );
})();
