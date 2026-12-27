/*
 * Tiny renderer for the Stint marketing pages.
 * Each page keeps the markup and component logic it had on the design canvas:
 * a <template id="dc-template"> with {{holes}}, <sc-if> and <sc-for>, plus a
 * `Component extends DCLogic` class. This file binds them to the live DOM and
 * updates only what changed on each setState.
 */
(function () {
  'use strict';

  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var ONLY_HOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;

  function lookup(scope, path) {
    var parts = path.split('.');
    var v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }

  function str(v) { return v == null || v === false ? '' : String(v); }

  function interpolate(tpl, scope) {
    return tpl.replace(HOLE, function (_, p) { return str(lookup(scope, p)); });
  }

  // Map canvas/React-style event attribute names to DOM events.
  function eventName(attr, el) {
    var n = attr.slice(2).toLowerCase();
    if (n === 'change' && el.tagName === 'INPUT' && el.type !== 'checkbox' && el.type !== 'radio') return 'input';
    if (n === 'doubleclick') return 'dblclick';
    return n;
  }

  // Compile a node list into binding updaters. Returns a function(scope).
  function bindTree(root) {
    var updaters = [];
    walk(root, updaters);
    return function (scope) {
      for (var i = 0; i < updaters.length; i++) updaters[i](scope);
    };
  }

  function walk(node, updaters) {
    var child = node.firstChild;
    while (child) {
      var next = child.nextSibling;
      if (child.nodeType === 3) {
        if (child.nodeValue.indexOf('{{') !== -1) bindText(child, updaters);
      } else if (child.nodeType === 1) {
        var tag = child.tagName.toLowerCase();
        if (tag === 'sc-if') bindIf(child, updaters);
        else if (tag === 'sc-for') bindFor(child, updaters);
        else {
          bindAttrs(child, updaters);
          if (tag !== 'template') walk(child, updaters);
        }
      }
      child = next;
    }
  }

  function bindText(textNode, updaters) {
    var tpl = textNode.nodeValue;
    var last = null;
    updaters.push(function (scope) {
      var v = interpolate(tpl, scope);
      if (v !== last) { textNode.nodeValue = v; last = v; }
    });
  }

  function bindAttrs(el, updaters) {
    var attrs = Array.prototype.slice.call(el.attributes);
    attrs.forEach(function (a) {
      var name = a.name, val = a.value;
      if (name.indexOf('hint-') === 0) { el.removeAttribute(name); return; }
      if (/^on[a-z]/i.test(name)) {
        var m = val.match(ONLY_HOLE);
        el.removeAttribute(name);
        if (!m) return;
        var path = m[1], ev = eventName(name, el);
        var box = { scope: null };
        el.addEventListener(ev, function (e) {
          var fn = lookup(box.scope, path);
          if (typeof fn === 'function') fn(e);
        });
        updaters.push(function (scope) { box.scope = scope; });
        return;
      }
      if (val.indexOf('{{') === -1) return;
      var last = null;
      updaters.push(function (scope) {
        var v = interpolate(val, scope);
        if (v === last) return;
        last = v;
        el.setAttribute(name, v);
        if (name === 'value' && 'value' in el && document.activeElement !== el) el.value = v;
      });
    });
  }

  function bindIf(el, updaters) {
    var m = (el.getAttribute('value') || '').match(ONLY_HOLE);
    var path = m ? m[1] : null;
    var anchor = document.createComment('if');
    var tpl = document.createDocumentFragment();
    while (el.firstChild) tpl.appendChild(el.firstChild);
    el.parentNode.replaceChild(anchor, el);
    var live = null; // { nodes, update }
    updaters.push(function (scope) {
      var on = !!(path && lookup(scope, path));
      if (on && !live) {
        var frag = tpl.cloneNode(true);
        var update = bindTree(frag);
        var nodes = Array.prototype.slice.call(frag.childNodes);
        update(scope);
        anchor.parentNode.insertBefore(frag, anchor.nextSibling);
        live = { nodes: nodes, update: update };
      } else if (!on && live) {
        live.nodes.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
        live = null;
      } else if (on && live) {
        live.update(scope);
      }
    });
  }

  function bindFor(el, updaters) {
    var m = (el.getAttribute('list') || '').match(ONLY_HOLE);
    var path = m ? m[1] : null;
    var as = el.getAttribute('as') || 'item';
    var anchor = document.createComment('for');
    var tpl = document.createDocumentFragment();
    while (el.firstChild) tpl.appendChild(el.firstChild);
    el.parentNode.replaceChild(anchor, el);
    var rows = []; // [{ nodes, update }]
    updaters.push(function (scope) {
      var list = (path && lookup(scope, path)) || [];
      // grow
      while (rows.length < list.length) {
        var frag = tpl.cloneNode(true);
        var update = bindTree(frag);
        var nodes = Array.prototype.slice.call(frag.childNodes);
        var after = rows.length ? rows[rows.length - 1].nodes[rows[rows.length - 1].nodes.length - 1] : anchor;
        after.parentNode.insertBefore(frag, after.nextSibling);
        rows.push({ nodes: nodes, update: update });
      }
      // shrink
      while (rows.length > list.length) {
        rows.pop().nodes.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
      }
      for (var i = 0; i < list.length; i++) {
        var s = Object.create(scope);
        s[as] = list[i];
        rows[i].update(s);
      }
    });
  }

  function DCLogic(props) {
    this.props = props || {};
    this.state = {};
  }
  DCLogic.prototype.setState = function (patch) {
    var p = typeof patch === 'function' ? patch(this.state, this.props) : patch;
    this.state = Object.assign({}, this.state, p);
    if (this.__schedule) this.__schedule();
  };
  DCLogic.prototype.componentDidMount = function () {};
  DCLogic.prototype.componentWillUnmount = function () {};
  DCLogic.prototype.renderVals = function () { return {}; };
  window.DCLogic = DCLogic;

  window.dcMount = function (Component, props) {
    var tplEl = document.getElementById('dc-template');
    var mount = document.getElementById('dc-root');
    var frag = tplEl.content.cloneNode(true);
    var update = bindTree(frag);
    var comp = new Component(props || {});
    var queued = false;
    function render() { queued = false; update(comp.renderVals()); }
    comp.__schedule = function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(render);
    };
    update(comp.renderVals());
    mount.appendChild(frag);
    comp.componentDidMount();
    window.addEventListener('pagehide', function () { comp.componentWillUnmount(); });
    return comp;
  };
})();
