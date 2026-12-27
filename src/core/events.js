// The simulation says what happened, drawing and sound listen. Cleared after every drawn frame.
export class Events { constructor() { this.list = [] } emit(type, data = {}) { this.list.push({ type, ...data }) } drain() { const l = this.list; this.list = []; return l } }
