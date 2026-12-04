import 'my-bs-controls/navigation/core';
declare module 'my-bs-controls/navigation/core' {
  interface BsNavigationSnapshot<RecordId extends string | number = string> {
    /** Application search state retained by the existing snapshot reducer. */
    listSearchText?: string;
  }
}
