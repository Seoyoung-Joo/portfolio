class PortfolioApp {
  constructor(data) {
    this.categories = data.categories;
    this.copyButton = document.getElementById('copy-project-link');
    this.siteTitle = document.title;
    this.store = new ProjectStore(data.projects);
    this.admin = new AdminController('1234');
    this.about = new AboutController();
    this.media = new MediaManager(this.store, this.admin);
    this.detail = new ProjectDetailView(this.store, this.categories, this.media, this.admin);
    this.renderer = new ProjectRenderer(this.store, this.categories, {
      onOpen: projectId => this.openProject(projectId),
      onAdd: categoryId => this.openAdd(categoryId)
    });
    this.addProjectModal = new AddProjectModal(this.store, this.renderer);
    this.orderPanel = new OrderPanel(this.store, this.detail);
  }

  init() {
    this.about.init();
    this.detail.init();
    this.renderer.render();
    this.bindEvents();
    this.bindGlobalHandlers();
    const url = new URL(location.href);
    const slug = url.searchParams.get('project');
    const linked = slug && this.store.projects.find(p => this.publicId(p) === slug);
    if (linked && !history.state?.portfolioProject) {
      // A shared link needs a Work entry beneath it, but a reload already has one.
      url.searchParams.delete('project');
      history.replaceState(null, '', url);
      this.openProject(linked.id);
    } else {
      if (slug && !linked) {
        url.searchParams.delete('project');
        history.replaceState(null, '', url);
      }
      this.restoreProject(history.state);
    }
  }

  publicId(project) {
    if (!project) return null;
    const published = this.store.findDefaultById(project.id) ||
      this.store.defaultProjects.find(p => p.title === project.title && p.cat === project.cat);
    return published?.id || null;
  }

  projectUrl(project) {
    const slug = this.publicId(project);
    if (!slug) return null;
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set('project', slug);
    return url.href;
  }

  async copyProjectLink() {
    const url = this.projectUrl(this.detail.currentProject());
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      if (this.projectUrl(this.detail.currentProject()) !== url) return;
      this.copyButton.textContent = 'Copied!';
      clearTimeout(this.copyTimer);
      this.copyTimer = setTimeout(() => { this.copyButton.textContent = 'Copy link'; }, 1800);
    } catch {
      window.prompt('Copy this project link', url);
    }
  }

  openProject(projectId) {
    const project = this.store.findById(projectId);
    if (this.detail.currentId || !project) return;
    history.pushState({ ...history.state, portfolioProject: projectId }, '',
      this.projectUrl(project) || location.href);
    this.restoreProject(history.state);
  }

  backToWork() {
    if (!this.detail.currentId || this.goingBack) return;
    if (history.state?.portfolioProject === this.detail.currentId) {
      this.goingBack = true;
      history.back();
    } else {
      this.restoreProject(null);
    }
  }

  restoreProject(state) {
    this.goingBack = false;
    const id = state?.portfolioProject;
    const project = id && this.store.findById(id);
    document.title = project ? project.title + ' | ' + this.siteTitle : this.siteTitle;
    this.copyButton.hidden = !this.publicId(project);
    this.copyButton.textContent = 'Copy link';
    if (project) {
      this.detail.open(id);
    } else if (this.detail.currentId) {
      this.media.closeLightbox();
      this.orderPanel.close();
      this.detail.close();
    }
  }

  bindEvents() {
    this.copyButton.addEventListener('click', () => this.copyProjectLink());
    window.addEventListener('popstate', event => this.restoreProject(event.state));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        this.backToWork();
        this.addProjectModal.close();
        this.orderPanel.close();
      }
    });

    document.getElementById('add-bg').addEventListener('click', event => {
      if (event.target === event.currentTarget) this.addProjectModal.close();
    });

    document.getElementById('order-panel-toggle')?.addEventListener('click', event => {
      event.preventDefault();
      this.toggleOrderPanel();
    });
  }

  bindGlobalHandlers() {
    window.checkAdmin = () => this.admin.check();
    window.showWork = () => this.showWork();
    window.showAbout = () => this.showAbout();
    window.closeDetail = () => this.backToWork();
    window.handleUpload = event => this.media.handleUpload(event);
    window.addURL = () => this.media.addUrl();
    window.openLightbox = (src, type, event) => this.media.openLightbox(src, type, event);
    window.closeLightbox = () => this.media.closeLightbox();
    window.saveDesc = () => this.detail.saveDesc();
    window.toggleBold = () => this.detail.toggleBold();
    window.openAdd = categoryId => this.openAdd(categoryId);
    window.closeAdd = () => this.addProjectModal.close();
    window.addProject = () => this.addProjectModal.add();
    window.saveOrder = () => this.saveOrder();
    window.toggleOrderPanel = () => this.toggleOrderPanel();
    window.closeOrderPanel = () => this.orderPanel.close();
    window.resetOrder = () => this.resetOrder();
  }

  showWork() {
    document.getElementById('work-content').classList.add('active');
    document.getElementById('about-content').classList.remove('active');
    document.getElementById('btn-work').classList.add('active');
    document.getElementById('btn-about').classList.remove('active');
  }

  showAbout() {
    document.getElementById('about-content').classList.add('active');
    document.getElementById('work-content').classList.remove('active');
    document.getElementById('btn-about').classList.add('active');
    document.getElementById('btn-work').classList.remove('active');
  }

  openAdd(categoryId) {
    if (!this.admin.canEdit()) return;
    this.addProjectModal.open(categoryId);
  }

  saveOrder() {
    if (!this.admin.canEdit()) return;
    this.orderPanel.save();
  }

  toggleOrderPanel() {
    if (!this.admin.canEdit()) return;
    this.orderPanel.toggle();
  }

  resetOrder() {
    if (!this.admin.canEdit()) return;
    this.orderPanel.resetDefault();
  }
}
