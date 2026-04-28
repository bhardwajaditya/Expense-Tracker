import { PermissionsAndroid, Platform } from 'react-native';

export type SmsPermissionStatus = 'granted' | 'denied' | 'never_ask_again';

export async function requestSmsPermission(): Promise<SmsPermissionStatus> {
  if (Platform.OS !== 'android') return 'denied';
  const result = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.READ_SMS,
    PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
  ]);
  const read = result[PermissionsAndroid.PERMISSIONS.READ_SMS];
  if (read === 'granted') return 'granted';
  if (read === 'never_ask_again') return 'never_ask_again';
  return 'denied';
}

export async function checkSmsPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  return PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_SMS);
}
