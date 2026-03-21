class Cache {
    constructor() {
        this.documents = new Map();
        this.references = new Map();
    }

    getDocument(filePath) {
        return this.documents.get(filePath) || null;
    }

    setDocument(filePath, parsedDoc) {
        this.documents.set(filePath, parsedDoc);
    }

    getReferences(filePath) {
        const cachedRefs = this.references.get(filePath);
        if (cachedRefs === undefined) {
            return [];
        }

        return cachedRefs;
    }

    setReferences(filePath, refs) {
        if (!Array.isArray(refs)) {
            this.references.set(filePath, []);
            return;
        }

        this.references.set(filePath, refs);
    }

    delete(filePath) {
        this.documents.delete(filePath);
        this.references.delete(filePath);
    }

    clear() {
        this.documents.clear();
        this.references.clear();
    }
}

module.exports = {
    cache: new Cache()
};