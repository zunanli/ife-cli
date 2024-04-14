;(function () {
  if (typeof window !== 'undefined' && window.WebSocket && !window.io) {
    var localIpAndPort = '${localIp}:${port}';
    asyncScript('//' + localIpAndPort + '/socket.io/socket.io.js', function () {
      if (!window.io) return false;
      var io = window.io;

      var socketOfSSRLiveReload = io('//' + localIpAndPort);
      socketOfSSRLiveReload.on('refresh', function () {
        showTip('SSRLiveReload: SSR has Changed!');
        location.reload(true);
      });

      socketOfSSRLiveReload.on('connect', function () {
        showTip('SSRLiveReload: Connected!');
      });

      socketOfSSRLiveReload.on('disconnect', function () {
        showTip('SSRLiveReload: Disconnect!');
      });

      function showTip(msg) {
        var refreshTipID = 'refreshTip';
        var refreshTipExisted = document.getElementById(refreshTipID);
        if (refreshTipExisted) {
          document.body.removeChild(refreshTipExisted);
        }

        var refreshTip = document.createElement('div');
        var cssText = 'text-align: center;position: absolute;top: 32px;right: 0;color: #fff;background: #000;width: 300px;height: 30px;line-height: 30px;padding: 5px;z-index: 11111;';
        refreshTip.id = refreshTipID;
        refreshTip.style.cssText = cssText;
        refreshTip.innerText = msg;
        document.body.appendChild(refreshTip);

        setTimeout(function () {
          var refreshTipToBeRemoved = document.getElementById(refreshTipID);
          if(refreshTipToBeRemoved) {
            document.body.removeChild(document.getElementById(refreshTipID));
          }
        }, 1500);
      }
    });
  }

  function asyncScript(src, callback) {
    var head = document.getElementsByTagName('head')[0];
    var script = document.createElement('script');

    script.onload = function () {
      script.onload = null;
      if (typeof callback === 'function') {
        callback();
      }
    };

    script.async = 1;
    script.src = src;

    head.insertBefore(script, head.lastChild);
  }
})();
