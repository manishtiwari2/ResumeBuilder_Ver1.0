import React, { useEffect, useId } from "react";
import { X } from "lucide-react";
import { GraphNode } from "../utils/analysisToGraph";

type NodeDetailDrawerProps = {
  isOpen: boolean;
  onClose: () => void;
  selectedNode: GraphNode | null;
};

export const NodeDetailDrawer: React.FC<NodeDetailDrawerProps> = ({
  isOpen,
  onClose,
  selectedNode,
}) => {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <>
      <div 
        className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm lg:hidden"
        onClick={onClose}
      />
      <div 
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed bottom-0 left-0 right-0 z-50 h-[60vh] rounded-t-3xl border-t border-white/[0.08] bg-[#0d0d12]/95 backdrop-blur-2xl shadow-2xl transition-transform lg:bottom-auto lg:left-auto lg:right-5 lg:top-[5%] lg:h-[90vh] lg:w-80 lg:rounded-3xl lg:border lg:border-white/[0.08]"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] p-5">
          <h2 id={titleId} className="text-lg font-semibold text-white">Node Detail</h2>
          <button 
            onClick={onClose}
            aria-label="Close node detail drawer"
            className="rounded-full p-2 text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5">
          {selectedNode ? (
            <div className="space-y-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Category</p>
                <p className="mt-1 text-sm font-medium text-zinc-200 capitalize">{selectedNode.category}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Label</p>
                <p className="mt-1 text-[15px] font-medium text-white">{selectedNode.label}</p>
              </div>
              {selectedNode.info && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Description</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{selectedNode.info}</p>
                </div>
              )}
              {selectedNode.match !== undefined && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Match</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-400">{selectedNode.match}%</p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <h3 className="text-base font-semibold text-white">Overview</h3>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Details</p>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
                  Select a node on the graph to see its details here.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
};
