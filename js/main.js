// Schließt eine Hinweisbox über ihr ×.
document.querySelectorAll('.alert-close').forEach((button) => {
    button.addEventListener('click', () => button.closest('.alert').remove());
});
