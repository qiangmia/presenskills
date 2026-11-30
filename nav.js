(function () {
  "use strict";
  var menus = function () {
    return Array.prototype.slice.call(document.querySelectorAll(".week-menu[open]"));
  };
  document.addEventListener("click", function (event) {
    menus().forEach(function (menu) {
      if (!menu.contains(event.target)) menu.removeAttribute("open");
    });
  });
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    menus().forEach(function (menu) { menu.removeAttribute("open"); });
  });
  Array.prototype.forEach.call(document.querySelectorAll(".week-menu nav a"), function (link) {
    link.addEventListener("click", function () {
      var menu = link.closest(".week-menu");
      if (menu) menu.removeAttribute("open");
    });
  });
})();
