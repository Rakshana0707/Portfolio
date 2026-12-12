// Web Speech API Voice Narrator for The Curious Mindscape
// Recites each page/spread with a refined editorial reading voice and notifies upon completion for automatic page turning.

import { portfolioData } from '../data/portfolioData';

class NarratorManager {
  private synth: SpeechSynthesis | null = null;
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private preferredVoice: SpeechSynthesisVoice | null = null;
  private isAutoNarrateActive: boolean = false;
  private onFinishedCallback: (() => void) | null = null;

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.synth = window.speechSynthesis;
      this.loadVoice();
      if (this.synth.onvoiceschanged !== undefined) {
        this.synth.onvoiceschanged = () => this.loadVoice();
      }
    }
  }

  private static readonly PREFERRED_ADULT_NATURAL_FEMALE = [
    /\baria\b/i,
    /\bjenny\b/i,
    /\bava\b/i,
    /\bemma\b/i,
    /\bsonia\b/i,
    /\bneerja\b/i,
    /\bmichelle\b/i,
    /\bnatasha\b/i,
    /\blibby\b/i,
    /\bclara\b/i,
    /\bmolly\b/i,
    /\bleah\b/i,
  ];

  private static readonly FEMALE_VOICE_PATTERNS = [
    /\bfemale\b/i,
    /\bwoman\b/i,
    ...NarratorManager.PREFERRED_ADULT_NATURAL_FEMALE,
    /\bsamantha\b/i,
    /\bkaren\b/i,
    /\bserena\b/i,
    /\bvictoria\b/i,
    /\bkate\b/i,
    /\bmoira\b/i,
    /\btessa\b/i,
    /\bveena\b/i,
    /\bfiona\b/i,
    /\ballison\b/i,
    /\bzoe\b/i,
    /\bstephanie\b/i,
    /\bnicky\b/i,
    /\bjoelle\b/i,
    /\bzira\b/i,
    /\bhazel\b/i,
    /\bsusan\b/i,
    /\beva\b/i,
    /\bheera\b/i,
    /\bcatherine\b/i,
    /\blinda\b/i,
    /^google us english$/i,
  ];

  private static readonly MALE_VOICE_PATTERNS = [
    /\bmale\b/i,
    /\bman\b/i,
    /\bdavid\b/i,
    /\bmark\b/i,
    /\bgeorge\b/i,
    /\bdaniel\b/i,
    /\bryan\b/i,
    /\bguy\b/i,
    /\bchristopher\b/i,
    /\beric\b/i,
    /\bsteffan\b/i,
    /\bandrew\b/i,
    /\bbrian\b/i,
    /\broger\b/i,
    /\bwilliam\b/i,
    /\bthomas\b/i,
    /\bliam\b/i,
    /\bprabhat\b/i,
    /\bravi\b/i,
    /\brishi\b/i,
    /\balex\b/i,
    /\bfred\b/i,
    /\barthur\b/i,
    /\boliver\b/i,
    /\bjames\b/i,
    /\brichard\b/i,
    /\bsean\b/i,
  ];

  private isFemaleVoice(voice: SpeechSynthesisVoice): boolean {
    return NarratorManager.FEMALE_VOICE_PATTERNS.some((pattern) => pattern.test(voice.name));
  }

  private isMaleVoice(voice: SpeechSynthesisVoice): boolean {
    return NarratorManager.MALE_VOICE_PATTERNS.some((pattern) => pattern.test(voice.name));
  }

  private isNaturalVoice(voice: SpeechSynthesisVoice): boolean {
    return /\b(natural|neural|online|enhanced|premium)\b/i.test(voice.name);
  }

  private scoreVoice(voice: SpeechSynthesisVoice): number {
    let score = 0;
    const isFemale = this.isFemaleVoice(voice);
    const isMale = this.isMaleVoice(voice);
    const isNatural = this.isNaturalVoice(voice);

    if (voice.lang.toLowerCase().startsWith('en')) score += 20;
    if (isFemale) score += 100;
    if (isMale) score -= 200;
    if (isNatural) score += 50;

    // Prefer adult neural voices (Aria, Jenny, Ava, Emma, Sonia, Neerja) over child/legacy voices
    if (NarratorManager.PREFERRED_ADULT_NATURAL_FEMALE.some((p) => p.test(voice.name))) {
      score += 40;
    }
    if (/\bgoogle\b/i.test(voice.name) && isFemale) {
      score += 30;
    }
    if (/\b(samantha|karen|serena|victoria)\b/i.test(voice.name)) {
      score += 25;
    }
    // Deprioritize child voices if adult natural female voices exist
    if (/\b(ana|maisie)\b/i.test(voice.name)) {
      score -= 30;
    }
    return score;
  }

  private loadVoice() {
    if (!this.synth) return;
    const voices = this.synth.getVoices();
    if (!voices || voices.length === 0) return;

    const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const pool = enVoices.length > 0 ? enVoices : voices;

    // Select the highest-scoring natural adult female English voice
    this.preferredVoice = pool.reduce((best, candidate) =>
      this.scoreVoice(candidate) > this.scoreVoice(best) ? candidate : best
    );
  }

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public isSpeaking(): boolean {
    return Boolean(this.synth && (this.synth.speaking || this.synth.pending));
  }

  public isAutoActive(): boolean {
    return this.isAutoNarrateActive;
  }

  public setAutoActive(active: boolean) {
    this.isAutoNarrateActive = active;
    if (!active) {
      this.stop();
    }
  }

  public stop() {
    this.onFinishedCallback = null;
    if (this.synth) {
      this.synth.cancel();
    }
    this.currentUtterance = null;
  }

  // Generate natural editorial spoken script for each spread
  public getScriptForSpread(spreadIndex: number): string {
    switch (spreadIndex) {
      case 0:
        return `Welcome to The Curious Mindscape: A Technical Portfolio and Systems Architecture Monograph by ${portfolioData.personal.name}, Software Systems undergraduate at Coimbatore Institute of Technology. Academic Standing: CGPA 8.15. Click Open Portfolio to begin exploring.`;

      case 1:
        return `Section 1. Frontispiece and Professional Introduction. ${portfolioData.personal.name}, Software Systems undergraduate at Coimbatore Institute of Technology. ${portfolioData.personal.executiveSummary} Academic Foundation: Integrated Master of Science in Software Systems at CIT, 2024 to Present, with a CGPA of 8.15.`;

      case 2:
        return `Section 2. Table of Contents and Competency Taxonomy. Exploring technical disciplines across programming languages including Java, Python, C++, and 8086 Assembly. Web and Backend frameworks: React, Tailwind CSS, Node.js, FastAPI, and Flask. Machine Learning with Scikit-learn, Pandas, NumPy, and predictive algorithms. Databases: Firebase, MySQL, and SQLite. AI APIs: Gemini API, GPT-4o, and Web Speech API.`;

      case 3: {
        const p1 = portfolioData.projects.find(p => p.id === 'globalpulse');
        const p2 = portfolioData.projects.find(p => p.id === 'campcon');
        return `Chapter 1. Web and Intelligence Systems. First, ${p1?.title}: ${p1?.subtitle}. ${p1?.problem} ${p1?.solution} Built with React, Vite, Node.js, and MySQL. Next, ${p2?.title}: ${p2?.subtitle}. ${p2?.problem} ${p2?.solution} Features role-based access control and digital QR verification.`;
      }

      case 4: {
        const p1 = portfolioData.projects.find(p => p.id === 'zyatra');
        const p2 = portfolioData.projects.find(p => p.id === 'civiclenstn');
        return `Chapter 2. AI, Tourism, and Civic Platforms. First, ${p1?.title}: ${p1?.subtitle}. ${p1?.problem} ${p1?.solution} Indexes 129 Indian heritage monuments with spatial search and real-time Gemini AI guidance. Next, ${p2?.title}: ${p2?.subtitle}. ${p2?.problem} ${p2?.solution} Employs multilingual natural language processing to cross-examine political promises against state spending.`;
      }

      case 5: {
        const p1 = portfolioData.projects.find(p => p.id === 'contextiq');
        const p2 = portfolioData.projects.find(p => p.id === 'microdelay');
        return `Chapter 3. Behavioral Machine Learning and Time Intelligence. First, ${p1?.title}: ${p1?.subtitle}. ${p1?.problem} ${p1?.solution} Next, ${p2?.title}: ${p2?.subtitle}. ${p2?.problem} ${p2?.solution} Trains personalized Random Forest regressors reducing prediction error by approximately 10 percent, with hands-free voice logging.`;
      }

      case 6: {
        const p1 = portfolioData.projects.find(p => p.id === 'skillsync');
        const p2 = portfolioData.projects.find(p => p.id === 'lifelink');
        return `Chapter 4. Collaborative AI and Vital Platforms. First, ${p1?.title}: ${p1?.subtitle}. ${p1?.problem} ${p1?.solution} Powered by GPT-4o for capability vector analysis and win probability estimation. Next, ${p2?.title}: ${p2?.subtitle}. ${p2?.problem} ${p2?.solution} Features real-time emergency dispatch, Aadhaar-based identity verification, and live blood-stock tracking.`;
      }

      case 7:
        return `Chapter 5. Track Record, Honors, and Leadership. Awarded Special Mention at Rac-a-thon, a 24-hour inter-college hackathon, for developing real-time software under time constraints. Participated in the Smart India Hackathon internal round. Served as Event Chairperson for Nalam Anbudan under Rotaract Club of Vaagai Gang 50, delivering gratitude packages to essential workers. Holds verified certifications from Simplilearn in Software Engineering and Machine Learning.`;

      case 8:
        return `Chapter 6. Final Contact Spread. ${portfolioData.personal.closingMessage} Reach Shiv Rakshana directly by email at ${portfolioData.personal.email}, or submit an inquiry using the direct correspondence terminal on this page. All projects are verified in source resumes.`;

      case 9:
        return `Executive Monograph Summary. The Curious Mindscape represents the technical volume of ${portfolioData.personal.name}, Software Systems undergraduate at Coimbatore Institute of Technology. Documenting academic systems in machine learning, full-stack development, and natural language processing. All credentials verified.`;

      default:
        return '';
    }
  }

  // Speak script and trigger onComplete callback
  public speak(text: string, onComplete?: () => void) {
    if (!this.synth || !text) {
      if (onComplete) onComplete();
      return;
    }

    this.stop();
    this.onFinishedCallback = onComplete || null;

    const utterance = new SpeechSynthesisUtterance(text);
    this.loadVoice();
    if (this.preferredVoice) {
      utterance.voice = this.preferredVoice;
    }

    utterance.rate = 0.96; // Natural editorial reading pace
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    utterance.onend = () => {
      this.currentUtterance = null;
      if (this.onFinishedCallback) {
        const cb = this.onFinishedCallback;
        this.onFinishedCallback = null;
        cb();
      }
    };

    utterance.onerror = (e) => {
      console.warn('SpeechSynthesis error:', e);
      this.currentUtterance = null;
      if (this.onFinishedCallback) {
        const cb = this.onFinishedCallback;
        this.onFinishedCallback = null;
        cb();
      }
    };

    this.currentUtterance = utterance;
    this.synth.speak(utterance);
  }
}

export const bookNarrator = new NarratorManager();
