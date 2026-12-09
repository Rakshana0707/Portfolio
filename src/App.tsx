import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Project } from './data/portfolioData';
import { BookCover } from './components/book/BookCover';
import { BookBackCover } from './components/book/BookBackCover';
import { BookSpread, BookSpreadHandle } from './components/book/BookSpread';
import { BookNavigation } from './components/book/BookNavigation';
import { TableOfContentsModal } from './components/book/TableOfContentsModal';
import { PdfVerificationModal } from './components/book/PdfVerificationModal';
import { ProjectDetailModal } from './components/book/ProjectDetailModal';
import { bookAudio } from './utils/audioUtils';
import { bookNarrator } from './utils/narratorUtils';

export function App() {
  // Navigation State:
  // 0 = Closed Front Hardcover
  // 1..8 = Interior Two-Page Spreads (Pages 1 to 16)
  // 9 = Closed Back Hardcover Jacket
  const [currentSpread, setCurrentSpread] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1); // 1 to 16
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const bookSpreadRef = useRef<BookSpreadHandle | null>(null);

  // Modals & view preferences
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [isTocOpen, setIsTocOpen] = useState<boolean>(false);
  const [isPdfAuditOpen, setIsPdfAuditOpen] = useState<boolean>(false);
  const [isSinglePageMode, setIsSinglePageMode] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(bookAudio.getMuted());
  const [isNarrating, setIsNarrating] = useState<boolean>(false);

  const totalInteriorSpreads = 8;
  const totalPages = 16;
  const isPortraitMode = isSinglePageMode || isMobileViewport;

  useEffect(() => {
    const handleResize = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Single consistent spread navigation handler
  const handleNavigateSpread = useCallback((newSpread: number, targetPage?: number) => {
    if (newSpread < 0 || newSpread > totalInteriorSpreads + 1) return;

    // If navigating between interior spreads while book is already open, trigger 3D physical page turn
    if (
      currentSpread >= 1 &&
      currentSpread <= totalInteriorSpreads &&
      newSpread >= 1 &&
      newSpread <= totalInteriorSpreads &&
      bookSpreadRef.current
    ) {
      if (newSpread === currentSpread + 1 && !targetPage) {
        bookSpreadRef.current.flipNext();
        return;
      } else if (newSpread === currentSpread - 1 && !targetPage) {
        bookSpreadRef.current.flipPrev();
        return;
      } else if (newSpread !== currentSpread) {
        bookSpreadRef.current.flipToSpread(newSpread);
        return;
      }
    }

    bookAudio.playPageTurn();
    if (newSpread >= 1 && newSpread <= totalInteriorSpreads) {
      setCurrentPage(targetPage ?? (newSpread - 1) * 2 + 1);
    } else if (newSpread === 0) {
      setCurrentPage(1);
    } else {
      setCurrentPage(totalPages);
    }
    setCurrentSpread(newSpread);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentSpread, totalInteriorSpreads, totalPages]);

  // Turn Next (forward)
  const handleTurnNext = useCallback(() => {
    if (currentSpread >= 1 && currentSpread <= totalInteriorSpreads && bookSpreadRef.current) {
      const canFlipWithinBook = isPortraitMode
        ? currentPage < totalPages
        : currentSpread < totalInteriorSpreads;

      if (canFlipWithinBook) {
        bookSpreadRef.current.flipNext();
        return;
      }
    }
    if (currentSpread < totalInteriorSpreads + 1) {
      handleNavigateSpread(currentSpread + 1);
    }
  }, [currentSpread, currentPage, isPortraitMode, totalInteriorSpreads, totalPages, handleNavigateSpread]);

  // Turn Prev (backward)
  const handleTurnPrev = useCallback(() => {
    if (currentSpread >= 1 && currentSpread <= totalInteriorSpreads && bookSpreadRef.current) {
      const canFlipBackWithinBook = isPortraitMode
        ? currentPage > 1
        : currentSpread > 1;

      if (canFlipBackWithinBook) {
        bookSpreadRef.current.flipPrev();
        return;
      }
    }
    if (currentSpread > 0) {
      const targetSpread = currentSpread - 1;
      const landingPage =
        currentSpread === totalInteriorSpreads + 1 && isPortraitMode ? totalPages : undefined;
      handleNavigateSpread(targetSpread, landingPage);
    }
  }, [currentSpread, currentPage, isPortraitMode, totalInteriorSpreads, totalPages, handleNavigateSpread]);

  // Position-based page clicks fallback (capped at interior boundaries):
  // Right half click -> turn forward (capped at spread 9)
  const handlePageClickForward = useCallback(() => {
    if (currentSpread < totalInteriorSpreads) {
      handleNavigateSpread(currentSpread + 1);
    }
  }, [currentSpread, totalInteriorSpreads, handleNavigateSpread]);

  // Left half click -> turn backward (capped at spread 1)
  const handlePageClickBackward = useCallback(() => {
    if (currentSpread > 1) {
      handleNavigateSpread(currentSpread - 1);
    }
  }, [currentSpread, handleNavigateSpread]);

  const handleToggleMute = () => {
    const nextMuted = bookAudio.toggleMute();
    setIsMuted(nextMuted);
  };

  const handleToggleNarrator = useCallback(() => {
    setIsNarrating((prev) => {
      if (prev) {
        bookNarrator.stop();
        return false;
      }
      return true;
    });
  }, []);

  // Audio Narrator: Recite current page and auto-turn on completion
  useEffect(() => {
    if (!isNarrating || isTocOpen || selectedProject || isPdfAuditOpen) {
      bookNarrator.stop();
      return;
    }

    const script = bookNarrator.getScriptForSpread(currentSpread);
    if (!script) {
      setIsNarrating(false);
      return;
    }

    bookNarrator.speak(script, () => {
      // Auto-turn to next spread if not on the back cover
      if (currentSpread < totalInteriorSpreads + 1) {
        handleTurnNext();
      } else {
        setIsNarrating(false);
      }
    });

    return () => {
      bookNarrator.stop();
    };
  }, [currentSpread, isNarrating, isTocOpen, selectedProject, isPdfAuditOpen, totalInteriorSpreads, handleTurnNext]);

  // Keyboard navigation listener (Left, Right, Escape, Home, End)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Do not intercept typing in inputs or textareas
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        handleTurnNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        handleTurnPrev();
      } else if (e.key === 'Escape') {
        if (selectedProject) setSelectedProject(null);
        else if (isTocOpen) setIsTocOpen(false);
        else if (isPdfAuditOpen) setIsPdfAuditOpen(false);
        else handleNavigateSpread(0);
      } else if (e.key === 'Home') {
        e.preventDefault();
        handleNavigateSpread(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        handleNavigateSpread(totalInteriorSpreads + 1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleTurnNext, handleTurnPrev, handleNavigateSpread, selectedProject, isTocOpen, isPdfAuditOpen, totalInteriorSpreads]);

  // Mobile-only screen-half tap navigation:
  // Tapping the left half of the phone screen -> previous page
  // Tapping the right half of the phone screen -> next page
  const handleMobileScreenClick = useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (!isMobileViewport || isTocOpen || selectedProject || isPdfAuditOpen) return;

    const selection = window.getSelection();
    if (selection && selection.toString().trim().length > 0) return;

    const target = e.target as HTMLElement;
    if (
      target.closest(
        'button, a, input, textarea, select, [role="button"], label, .interactive-element'
      )
    ) {
      return;
    }

    if (e.clientX < window.innerWidth / 2) {
      handleTurnPrev();
    } else {
      handleTurnNext();
    }
  }, [isMobileViewport, isTocOpen, selectedProject, isPdfAuditOpen, handleTurnPrev, handleTurnNext]);

  return (
    <div className="min-h-screen book-desk-atmosphere text-stone-100 flex flex-col justify-between selection:bg-amber-400 selection:text-stone-950 font-inter antialiased">
      
      {/* Top Atmospheric Ambient Glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 max-w-4xl h-48 bg-amber-500/5 blur-[120px] pointer-events-none" />

      {/* Main Book Stage */}
      <main
        onClick={isMobileViewport ? handleMobileScreenClick : undefined}
        className="flex-grow flex items-center justify-center pt-14 sm:pt-20 pb-20 px-1.5 sm:px-4"
      >
        {currentSpread === 0 ? (
          /* Closed Front Hardcover */
          <div className="cover-transition w-full flex justify-center">
            <BookCover
              onOpenBook={() => handleNavigateSpread(1)}
              onOpenTableOfContents={() => setIsTocOpen(true)}
              onOpenPdfAudit={() => setIsPdfAuditOpen(true)}
            />
          </div>
        ) : currentSpread === totalInteriorSpreads + 1 ? (
          /* Closed Back Hardcover Jacket */
          <div className="cover-transition w-full flex justify-center">
            <BookBackCover
              onReopenBook={() => handleNavigateSpread(1)}
              onReturnToCover={() => handleNavigateSpread(0)}
              onOpenPdfAudit={() => setIsPdfAuditOpen(true)}
            />
          </div>
        ) : (
          /* Interior Physical 3D Book Spreads (Spreads 1 to 8 / Pages 1 to 16) */
          <BookSpread
            ref={bookSpreadRef}
            spreadIndex={currentSpread}
            initialPage={currentPage}
            onOpenProjectModal={(project) => setSelectedProject(project)}
            onSelectChapter={(spreadIdx) => handleNavigateSpread(spreadIdx)}
            onOpenPdfAudit={() => setIsPdfAuditOpen(true)}
            onSpreadChange={(newSpreadIdx) => setCurrentSpread(newSpreadIdx)}
            onPageChange={(newPage) => setCurrentPage(newPage)}
            onTurnPageForward={handlePageClickForward}
            onTurnPageBackward={handlePageClickBackward}
            isSinglePageMode={isSinglePageMode}
          />
        )}
      </main>

      {/* Persistent Navigation Toolbar & Floating Console */}
      <BookNavigation
        currentSpread={currentSpread}
        currentPage={currentPage}
        totalSpreads={totalInteriorSpreads}
        totalPages={totalPages}
        isPortraitMode={isPortraitMode}
        onNavigateSpread={handleNavigateSpread}
        onTurnPrev={handleTurnPrev}
        onTurnNext={handleTurnNext}
        onOpenTableOfContents={() => setIsTocOpen(true)}
        onOpenPdfAudit={() => setIsPdfAuditOpen(true)}
        isSinglePageMode={isSinglePageMode}
        onToggleSinglePageMode={() => setIsSinglePageMode(!isSinglePageMode)}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        isNarrating={isNarrating}
        onToggleNarrator={handleToggleNarrator}
      />

      {/* Interactive Modals */}
      <TableOfContentsModal
        isOpen={isTocOpen}
        onClose={() => setIsTocOpen(false)}
        onSelectChapter={(spreadIdx) => handleNavigateSpread(spreadIdx)}
        currentSpread={currentSpread}
      />

      <PdfVerificationModal
        isOpen={isPdfAuditOpen}
        onClose={() => setIsPdfAuditOpen(false)}
      />

      <ProjectDetailModal
        project={selectedProject}
        onClose={() => setSelectedProject(null)}
      />

    </div>
  );
}

export default App;
