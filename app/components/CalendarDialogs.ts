"use client";

import dynamic from "next/dynamic";

// Event actions render immediately without suspending the visible calendar.
export { EventDetailPopover } from "./EventDetailPopover";
export { EventFormModal } from "./EventFormModal";
export { EventSidebar } from "./EventSidebar";
export { RecurringEventDeleteModal } from "./RecurringEventDeleteModal";
export { RecurringEventMoveModal } from "./RecurringEventMoveModal";

export const ImportantDayEditorPopover = dynamic(() => import("./ImportantDayEditorPopover").then((module) => module.ImportantDayEditorPopover));
export const TodoFormModal = dynamic(() => import("./TodoFormModal").then((module) => module.TodoFormModal));
