import { useStore } from "../state/store";

export const closeDialog = () => useStore.getState().setDialog(null);
