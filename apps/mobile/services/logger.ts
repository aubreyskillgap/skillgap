export class Logger {
  static ENABLED = true;

  static error(...args: any[]) {
    if (!this.ENABLED) return;
    const date = Date();
    console.error(date, " (ERROR) :", ...args);
  }

  static info(...args: any[]) {
    if (!this.ENABLED) return;
    const date = Date();
    console.log(date, " (INFO) : ", ...args);
  }
}
