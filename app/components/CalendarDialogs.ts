"use client";

import dynamic from "next/dynamic";

export const EventFormModal = dynamic(() => import("./EventFormModal").then((module) => module.EventFormModal));
export const EventDetailPopover = dynamic(() => import("./EventDetailPopover").then((module) => module.EventDetailPopover));
export const EventSidebar = dynamic(() => import("./EventSidebar").then((module) => module.EventSidebar));
export const ImportantDayEditorPopover = dynamic(() => import("./ImportantDayEditorPopover").then((module) => module.ImportantDayEditorPopover));
export const RecurringEventDeleteModal = dynamic(() => import("./RecurringEventDeleteModal").then((module) => module.RecurringEventDeleteModal));
export const RecurringEventMoveModal = dynamic(() => import("./RecurringEventMoveModal").then((module) => module.RecurringEventMoveModal));
export const TodoFormModal = dynamic(() => import("./TodoFormModal").then((module) => module.TodoFormModal));
