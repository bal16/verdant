type EventCallback<T = unknown> = (data?: T) => void;

class EventEmitter {
  // Gunakan any[] secara internal agar bisa menampung callback dengan berbagai macam tipe T
  private events: Record<string, any[]> = {};

  on<T>(event: string, callback: EventCallback<T>) {
    if (!this.events[event]) {
      this.events[event] = [];
    }
    this.events[event].push(callback);

    // Return an unsubscribe function
    return () => this.off(event, callback);
  }

  off<T>(event: string, callback: EventCallback<T>) {
    if (!this.events[event]) return;
    this.events[event] = this.events[event].filter((cb) => cb !== callback);
  }

  emit<T>(event: string, data?: T) {
    if (!this.events[event]) return;
    this.events[event].forEach((callback) => callback(data));
  }
}

export const EventBus = new EventEmitter();
