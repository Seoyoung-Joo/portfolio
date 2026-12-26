class ProjectStore {
  constructor(defaultProjects) {
    this.defaultProjects = defaultProjects;
    this.projectOrder = new Map(defaultProjects.map((project, index) => [project.id, index]));
    this.mediaOrderVersion = 'media-order-6';
    this.mediaOrderVersionKey = 'pf_media_order_version';
    this.projects = this.loadProjects();
    this.migrateMediaOrder();
    this.save();
  }

  loadProjects() {
    const savedProjects = JSON.parse(localStorage.getItem('pf_projects') || 'null');
    if (!Array.isArray(savedProjects) || savedProjects.length === 0) {
      return this.cloneDefaults();
    }
    return this.mergeSavedProjects(savedProjects);
  }

  cloneDefaults() {
    return this.defaultProjects.map(project => ({
      ...project,
      media: (project.media || []).map(media => ({ ...media }))
    }));
  }

  mergeSavedProjects(savedProjects) {
    const defaultById = new Map(this.defaultProjects.map(project => [project.id, project]));
    // The editor created the original punchcard draft with a timestamp ID.
    // Keep its ID for locally saved descriptions and append the published demo once.
    const punchcard = defaultById.get('emotion-punchcard-generator');
    const birdHouse = defaultById.get('bird-house');
    const seen = new Set();
    const merged = savedProjects
      .filter(project => project && project.id && !seen.has(project.id))
      .map(project => {
        seen.add(project.id);
        // Keep the editor ID for local descriptions. Import the gallery only once.
        const birdDraft = birdHouse && /^\d+$/.test(project.id) &&
          project.cat === birdHouse.cat && project.title === birdHouse.title;
        if (birdHouse && (birdDraft || project.id === birdHouse.id)) {
          seen.add(birdHouse.id);
          if (birdDraft && !project.birdGalleryImported) {
            return {
              ...birdHouse, ...project,
              birdGalleryImported: true,
              previousDraftMedia: project.media || [],
              media: birdHouse.media.map(item => ({ ...item }))
            };
          }
          const media = [...(project.media || birdHouse.media)];
          const next = birdHouse.media.find(item => item.src === 'bird-house/birdpad_05-sdr.mp4');
          const oldClip = media.findIndex(item => item.src === 'bird-house/birdpad_05.mp4');
          if (next && oldClip >= 0) media[oldClip] = { ...media[oldClip], ...next };
          const previous = media.findIndex(item => item.src === 'bird-house/birdpad_04vid.mp4');
          if (next && previous >= 0 && !media.some(item => item.src === next.src)) {
            media.splice(previous + 1, 0, { ...next });
          }
          return { ...birdHouse, ...project, media };
        }
        const isDraft = punchcard && /^\d+$/.test(project.id) && project.cat === punchcard.cat &&
            project.title === punchcard.title && !defaultById.has(project.id);
        if (punchcard && (isDraft || project.id === punchcard.id)) {
          seen.add(punchcard.id);
          const media = [...(project.media || punchcard.media)];
          const demo = punchcard.media.find(item => item.type === 'video');
          const index = media.findIndex(item => item.src === demo.src);
          if (index >= 0) media[index] = { ...media[index], poster: demo.poster };
          else if (isDraft) media.push({ ...demo });
          return { ...punchcard, ...project, media };
        }
        const defaultProject = defaultById.get(project.id);
        return defaultProject ? { ...defaultProject, ...project } : project;
      });

    this.defaultProjects.forEach(project => {
      if (!seen.has(project.id)) {
        merged.push({ ...project, media: (project.media || []).map(media => ({ ...media })) });
      }
    });

    return merged;
  }

  migrateMediaOrder() {
    if (localStorage.getItem(this.mediaOrderVersionKey) === this.mediaOrderVersion) return;
    this.projects.forEach(project => {
      const defaultProject = this.findDefaultById(project.id);
      if (!defaultProject) return;
      project.media = (defaultProject.media || []).map(media => ({ ...media }));
    });
  }

  save() {
    try {
      localStorage.setItem('pf_projects', JSON.stringify(this.projects));
      localStorage.setItem(this.mediaOrderVersionKey, this.mediaOrderVersion);
      return true;
    } catch (err) {
      alert('This file is too large to save in the browser. Use a videos/ path or a smaller image.');
      return false;
    }
  }

  byCategory(categoryId) {
    const projects = this.projects.filter(project => project.cat === categoryId);
    if (categoryId !== 'installation') return projects;

    // Editor drafts have browser-specific IDs. Sort only the display copy.
    const priority = new Map([['Bird House', 0], ['The World of Olympia', 1]]);
    const rank = project => priority.get(project.title) ?? priority.size;
    return projects.sort((a, b) => rank(a) - rank(b));
  }

  findById(projectId) {
    return this.projects.find(project => project.id === projectId);
  }

  findDefaultById(projectId) {
    return this.defaultProjects.find(project => project.id === projectId);
  }

  add(project) {
    this.projects.push(project);
    this.save();
  }

  delete(projectId) {
    this.projects = this.projects.filter(project => project.id !== projectId);
    this.save();
  }

  moveMedia(projectId, index, offset) {
    const project = this.findById(projectId);
    if (!project || !Array.isArray(project.media)) return false;
    const from = index;
    const to = from + offset;
    if (from < 0 || to < 0 || to >= project.media.length) return false;
    const moved = project.media.splice(from, 1)[0];
    project.media.splice(to, 0, moved);
    return true;
  }

  resetMediaDefaultOrder(projectId) {
    const project = this.findById(projectId);
    const defaultProject = this.findDefaultById(projectId);
    if (!project || !defaultProject) return false;
    project.media = (defaultProject.media || []).map(media => ({ ...media }));
    return this.save();
  }
}
