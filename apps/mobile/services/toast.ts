import RNToast from "react-native-toast-message";

export function ToastBox(
  type: 'success' | 'error' | 'info' | 'warning' | 'custom',
  description: string,
  title?: string,
  position: 'top' | 'bottom' = 'top',
  customProps?: object
) {
  // Map type to a display-friendly title if not provided
  const defaultTitle = type.charAt(0).toUpperCase() + type.slice(1);
  const displayTitle = title || defaultTitle;

  RNToast.show({
    type,
    text1: displayTitle,
    text2: description,
    visibilityTime: 4000,
    autoHide: true,
    position,
    topOffset: position === 'top' ? 60 : undefined,
    bottomOffset: position === 'bottom' ? 80 : undefined,
    props: customProps,
  });
}

export class Toast {
  static success(message: string, title?: string) {
    ToastBox('success', message, title);
  }

  static error(message: string, title?: string) {
    ToastBox('error', message, title);
  }

  static info(message: string, title?: string) {
    ToastBox('info', message, title);
  }

  static warning(message: string, title?: string) {
    ToastBox('warning', message, title);
  }
}
