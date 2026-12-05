class ClientView {
    constructor(containerId) {
        this.container = document.getElementById(containerId);

        if (!this.container) {
            throw new Error(`Контейнер ${containerId} не найден`);
        }
    }

    createElement(tag, className, text) {
        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== undefined) {
            element.textContent = text;
        }

        return element;
    }

    
render(clients, user, stats, currentFilter, currentSearch) {
    this.container.replaceChildren();

    // Информация о пользователе
    this.container.appendChild(
        this.createElement(
            "p",
            "clients-user-info",
            user ? `Пользователь: ${user}` : "Вы не авторизованы"
        )
    );

    // Статистика
    const statistics = this.createElement("div", "clients-statistics");

    [
        { label: "Всего клиентов", value: stats.total },
        { label: "VIP-клиентов", value: stats.vip },
        { label: "Обычных клиентов", value: stats.regular }
    ].forEach(item => {
        const card = this.createElement("div", "clients-stat-card");

        card.append(
            this.createElement("span", "", item.label),
            this.createElement("strong", "", item.value)
        );

        statistics.appendChild(card);
    });

    this.container.appendChild(statistics);

    // Панель управления
    if (user) {
        const controls = this.createElement("div", "clients-controls");

        const addButton = this.createElement(
            "button",
            "clients-button clients-button-primary",
            "+ Добавить клиента"
        );
        addButton.type = "button";
        addButton.dataset.action = "add-client";

        const searchInput = this.createElement("input");
        searchInput.type = "search";
        searchInput.placeholder = "Поиск по имени, ID или телефону...";
        searchInput.value = currentSearch;
        searchInput.dataset.action = "search-clients";

        const searchButton = this.createElement(
            "button",
            "clients-button",
            "Найти"
        );
        searchButton.type = "button";
        searchButton.dataset.action = "apply-search";

        const filterSelect = this.createElement("select");
        filterSelect.dataset.action = "filter-clients";

        [
            { value: "all", text: "Все клиенты" },
            { value: "vip", text: "VIP-клиенты" },
            { value: "regular", text: "Без VIP-статуса" }
        ].forEach(filter => {
            const option = this.createElement("option", "", filter.text);
            option.value = filter.value;
            option.selected = filter.value === currentFilter;
            filterSelect.appendChild(option);
        });

        controls.append(
            addButton,
            searchInput,
            searchButton,
            filterSelect
        );

        this.container.appendChild(controls);
    }

    // Таблица клиентов
    const tableWrapper = this.createElement(
        "div",
        "clients-table-wrapper"
    );

    const table = this.createElement("table", "clients-table");
    const thead = this.createElement("thead");
    const headerRow = this.createElement("tr");

    ["ID", "ФИО", "Телефон", "Статус", "Действия"].forEach(title => {
        headerRow.appendChild(this.createElement("th", "", title));
    });

    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = this.createElement("tbody");

    if (clients.length === 0) {
        const row = this.createElement("tr");
        const cell = this.createElement(
            "td",
            "clients-empty",
            "Клиенты не найдены."
        );
        cell.colSpan = 5;
        row.appendChild(cell);
        tbody.appendChild(row);
    }

    clients.forEach(client => {
        const row = this.createElement("tr");
        row.dataset.clientId = client.id;

        row.append(
            this.createElement("td", "client-id", client.id),
            this.createElement("td", "client-name", client.fullName),
            this.createElement("td", "client-phone", client.phone),
            this.createElement(
                "td",
                client.vipStatusId ? "vip-status" : "regular-status",
                client.vipStatusId
                    ? `VIP · ${client.vipStatusId}`
                    : "Обычный"
            )
        );

        const actions = this.createElement("td", "client-actions");

        if (user) {
            const editButton = this.createElement(
                "button",
                "clients-button",
                "Изменить"
            );
            editButton.type = "button";
            editButton.dataset.action = "edit-client";

            const deleteButton = this.createElement(
                "button",
                "clients-button clients-button-danger",
                "Удалить"
            );
            deleteButton.type = "button";
            deleteButton.dataset.action = "delete-client";

            actions.append(editButton, deleteButton);
        } else {
            actions.textContent = "—";
        }

        row.appendChild(actions);
        tbody.appendChild(row);
    });

    table.appendChild(tbody);
    tableWrapper.appendChild(table);
    this.container.appendChild(tableWrapper);
}
}
