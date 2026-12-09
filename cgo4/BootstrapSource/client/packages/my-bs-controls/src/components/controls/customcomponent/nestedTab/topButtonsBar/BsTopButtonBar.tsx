import React, { useEffect, useRef, useState } from "react";
import * as FaIcons from "react-icons/fa";
import * as IoIcons from "react-icons/io";
import * as GiIcons from "react-icons/gi";
// import "../../bsCommon/BaseComponents.css";
import "../../../css/BaseComponents.css";
import "./BsTopButtonBar.css";
import { UITopButtonAction, UITopButtonItem } from "./topButtonBar.types";
import { BsButtonControl } from "../../../basecontrol";
const IconMap = {
    ...FaIcons, ...IoIcons, ...GiIcons
};
type Props = {
    parentKey: string;
    childId?: string | number | null;
    items: UITopButtonItem[];
    onAction: (a: UITopButtonAction) => void;
};
export default function BsTopButtonBar({ parentKey, childId, items, onAction, }: Props) {
    const [showMenu, setShowMenu] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const [hiddenKeys, setHiddenKeys] = useState<Set<string | number>>(new Set());
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setShowMenu(false);
            }
        };
        if (showMenu) {
            document.addEventListener("mousedown", handleClickOutside);
        }
        else {
            document.removeEventListener("mousedown", handleClickOutside);
        }
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [
        showMenu
    ]);
    // Auto-hide buttons RTL when the header row overflows. Keep "AllMenu" always visible.
    useEffect(() => {
        // requestAnimationFrame id (used to prevent resize loops)
        let rafId: number | null = null;
        /**
         * Measures available space and hides buttons from RIGHT → LEFT
         * when toolbar overflows.
         */
        const measure = () => {
            const listEl = listRef.current;
            if (!listEl)
                return;
            // Find the top toolbar container (parent row)
            const topbar = listEl.closest(".headerToolbarRow") as HTMLElement | null;
            if (!topbar)
                return;
            // Reset hidden state before re-measuring
            setHiddenKeys(new Set());
            // Get all visible button DOM nodes
            const btnNodes = Array.from(listEl.querySelectorAll<HTMLButtonElement>(".bsButton"));
            /**
             * Prepare item data in display order
             */
            const visibleItemsRaw = items
                .filter((i) => !i.hidden)
                .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
            const keyToItem = new Map<string, UITopButtonItem>();
            visibleItems.forEach((i) => keyToItem.set(String(i.key), i));
            const nodeToItem = new Map<HTMLElement, UITopButtonItem>();
            btnNodes.forEach((node) => {
                const key = node.getAttribute("data-key");
                if (key && keyToItem.has(key)) {
                    nodeToItem.set(node, keyToItem.get(key)!);
                }
            });
            // Last button (AllMenu) should never hide
            const lastBtnNode = btnNodes[btnNodes.length - 1];
            const lastItem = lastBtnNode && nodeToItem.get(lastBtnNode);
            const isLastAllMenu = lastItem?.label === "AllMenu";
            const candidates = isLastAllMenu
                ? btnNodes.slice(0, -1)
                : btnNodes.slice();
            // Show all wrappers first
            [
                ...candidates, lastBtnNode
            ].forEach((node) => {
                if (!node)
                    return;
                const wrapper = node.closest(".bs-btn-wrapper") as HTMLElement | null;
                if (wrapper)
                    wrapper.style.display = "inline-flex";
            });
            const hidden = new Set<string | number>();
            // Hide buttons RIGHT → LEFT
            for (let i = candidates.length - 1; i >= 0; i--) {
                if (topbar.scrollWidth > topbar.clientWidth) {
                    const node = candidates[i];
                    const item = nodeToItem.get(node);
                    if (!item)
                        continue;
                    hidden.add(item.key);
                    const wrapper = node.closest(".bs-btn-wrapper") as HTMLElement | null;
                    if (wrapper)
                        wrapper.style.display = "none";
                }
                else {
                    break;
                }
            }
            setHiddenKeys(hidden);
        };
        /**
         * Schedule measure() safely using requestAnimationFrame.
         * This prevents ResizeObserver → DOM mutation → ResizeObserver loops.
         */
        const scheduleMeasure = () => {
            // Prevent multiple RAF calls in the same frame
            if (rafId !== null)
                return;
            rafId = requestAnimationFrame(() => {
                rafId = null;
                measure();
            });
        };
        /**
         * ResizeObserver watches toolbar width changes
         */
        const ro = new ResizeObserver(scheduleMeasure);
        const topbar = listRef.current?.closest(".headerToolbarRow") as HTMLElement | null;
        if (topbar) {
            ro.observe(topbar);
        }
        // Initial measurement on mount / items change
        scheduleMeasure();
        return () => {
            // Cleanup RAF and observer
            if (rafId !== null) {
                cancelAnimationFrame(rafId);
            }
            ro.disconnect();
        };
    }, [
        items
    ]);
    const visibleItems = items
        .filter((i) => !i.hidden)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const emitAction = (btn: UITopButtonItem) => {
        onAction({
            key: btn.key,
            parentKey,
            childId: childId ?? null,
            topButtonKey: btn.key,
            label: btn.label
        });
    };
    return (<div className="bsButton-list" ref={listRef}>
      {visibleItems.map((btn, idx) => {
            const IconComponent = btn.icon
                ? (IconMap[btn.icon as keyof typeof IconMap] as React.ComponentType<{
                    size?: number;
                }>)
                : null;
            const isHidden = hiddenKeys.has(btn.key);
            if (btn.label === "AllMenu") {
                return (<div key={btn.key} className="bsButton-menu-container" ref={menuRef}>
              <BsButtonControl title={btn.label}
                  disabled={!!btn.disabled} onClick={
                  () => setShowMenu((prev) => !prev)}
                  className="bsButton top-button-header" data-key={
                  String(btn.key)}>
                {IconComponent && <IconComponent size={18}/>}
              </BsButtonControl>

              {showMenu && (<div className="bsButton-dropdown">
                  {visibleItems
                            .filter((i) => i.label !== "AllMenu")
                            .map((i) => {
                            const DropdownIcon = i.icon &&
                                (IconMap[i.icon as keyof typeof IconMap] as React.ComponentType<{
                                    size?: number;
                                }>);
                            return (<BsButtonControl key={
                                i.key} title={
                                i.label} disabled={
                                !!i.disabled} onClick={
                                () => {
                                    emitAction(i);
                                    setShowMenu(false);
                                }} className="bsButton-dropdown-item">
                          {DropdownIcon && <DropdownIcon size={16}/>}
                          <span className="bs-menu-button-label">{i.label}</span>
                        </BsButtonControl>);
                        })}
                </div>)}
            </div>);
            }
            return (<BsButtonControl key={btn.key}
                title={btn.label} disabled={!!btn.disabled}
                onClick={() => emitAction(btn)}
                className="bsButton top-button-header" data-key={
                String(btn.key)}>
            {IconComponent && <IconComponent size={18}/>}
          </BsButtonControl>);
        })}
    </div>);
}
