type MaintenanceListener = (isMaintenance: boolean) => void;

class MaintenanceStore {
  private isMaintenance: boolean = false;
  private listeners: Set<MaintenanceListener> = new Set();

  setMaintenance(value: boolean) {
    if (this.isMaintenance !== value) {
      this.isMaintenance = value;
      this.listeners.forEach((listener) => listener(value));
    }
  }

  getMaintenance(): boolean {
    return this.isMaintenance;
  }

  subscribe(listener: MaintenanceListener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const maintenanceStore = new MaintenanceStore();
