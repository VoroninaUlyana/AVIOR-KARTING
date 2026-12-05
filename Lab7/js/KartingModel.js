class KartingModel {
    constructor(collections = {}) {
        this.collections = collections;
        this.storageKey = "aviorKartingData";

        // Поля с датами для каждой коллекции
        this.dateFields = {
            clients: ["createdAt"], 
            bookings: ["createdAt", "dateTime"],
            subscriptions: ["createdAt", "startDate", "endDate"],
            payments: ["createdAt", "paymentDate"]
        };
    }

    save() {
        try {
            const data = {};

            for (const [name, collection] of Object.entries(this.collections)) {
                data[name] = collection._objs;
            }

            localStorage.setItem(
                this.storageKey,
                JSON.stringify(data)
            );

            return true;
        } catch (error) {
            console.error("Ошибка сохранения:", error);
            return false;
        }
    }

    restore() {
        try {
            const savedData = localStorage.getItem(this.storageKey);

            if (!savedData) {
                return false;
            }

            const data = JSON.parse(savedData);

            // Сначала подготавливаем и проверяем все коллекции
            const restoredCollections = {};

            for (const [name, collection] of Object.entries(this.collections)) {
                if (!Array.isArray(data[name])) {
                    continue;
                }

                const fields = this.dateFields[name] || ["createdAt"];

                const restoredObjects = data[name].map(obj => {
                    const restored = { ...obj };

                    for (const field of fields) {
                        if (
                            restored[field] &&
                            typeof restored[field] === "string"
                        ) {
                            const date = new Date(restored[field]);

                            if (Number.isNaN(date.getTime())) {
                                throw new Error(
                                    `Некорректная дата ${field} в коллекции ${name}`
                                );
                            }

                            restored[field] = date;
                        }
                    }

                    return restored;
                });

                // Проверяем данные, не изменяя текущую коллекцию
                const temporaryCollection = new Collection(
                    [],
                    collection._schema
                );

                if (!temporaryCollection.restoreAll(restoredObjects)) {
                    throw new Error(
                        `Некорректные данные в коллекции ${name}`
                    );
                }

                restoredCollections[name] = restoredObjects;
            }

            // Применяем изменения только после проверки всех коллекций
            for (const [name, objects] of Object.entries(restoredCollections)) {
                this.collections[name].restoreAll(objects);
            }

            return true;

        } catch (error) {
            console.error("Ошибка восстановления:", error);
            return false;
        }
    }

    getCollection(name) {
        return this.collections[name] || null;
    }

    add(name, object) {
        const collection = this.getCollection(name);

        if (!collection) return false;

        const result = collection.addObj(object);

        if (result) this.save();

        return result;
    }

    edit(name, id, changes) {
        const collection = this.getCollection(name);

        if (!collection) return false;

        const result = collection.editObj(id, changes);

        if (result) this.save();

        return result;
    }

    remove(name, id) {
        const collection = this.getCollection(name);

        if (!collection) return false;

        const result = collection.removeObj(id);

        if (result) this.save();

        return result;
    }
}